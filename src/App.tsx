import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Loader2, Lock, Plus, Settings, ShieldCheck } from 'lucide-react';
import type { ActiveTab, VaultDocument } from './types';
import { auth } from './firebase';
import { mergeDocuments, type VaultBackupPayload } from './utils/backup';
import {
  getActiveAlertsCount,
  getNotificationPermission,
  requestNotificationPermission,
  sendExpiryDigestNotification,
  type BrowserNotifPermission,
} from './utils/notifications';
import {
  loadSecurityConfig,
  saveSecurityConfig,
  type SecurityConfig,
} from './utils/security';
import {
  STARTER_CLEARED_KEY,
  buildStarterDocuments,
  loadDocumentsFromStorage,
  loadDraftsFromStorage,
  loadNotificationPref,
  markStarterCleared,
  saveDocumentsToStorage,
  saveDraftsToStorage,
  saveNotificationPref,
  splitDraftDocuments,
} from './utils/storage';
import { fetchUserAccountProfile, type UserAccountDoc } from './utils/userProfile';
import { AlertsView } from './components/AlertsView';
import { AuthErrorBoundary } from './components/AuthErrorBoundary';
import { BottomNav } from './components/BottomNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { DocumentDetailView } from './components/DocumentDetailView';
import { LockScreen } from './components/LockScreen';
import { LoginView } from './components/LoginView';
import { ScanAddView } from './components/ScanAddView';
import { SettingsModal } from './components/SettingsModal';
import { TabSkeleton } from './components/TabSkeleton';
import { VaultDashboard } from './components/VaultDashboard';

const TAB_SKELETON_MS = 240;

const TAB_ORDER: Record<ActiveTab, number> = {
  vault: 0,
  scan: 1,
  alerts: 2,
};

function VaultApp() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accountProfile, setAccountProfile] = useState<UserAccountDoc | null>(null);

  const [initialPartition] = useState(() => {
    const rawDocs = loadDocumentsFromStorage();
    const { vaultDocs, draftDocs } = splitDraftDocuments(rawDocs);
    const savedDrafts = loadDraftsFromStorage();
    const byId = new Map<string, VaultDocument>();
    for (const d of draftDocs) byId.set(d.id, d);
    for (const d of savedDrafts) byId.set(d.id, d);
    return { vaultDocs, drafts: Array.from(byId.values()) };
  });

  const [documents, setDocuments] = useState<VaultDocument[]>(() => initialPartition.vaultDocs);
  const [drafts, setDrafts] = useState<VaultDocument[]>(() => initialPartition.drafts);
  const [activeTab, setActiveTab] = useState<ActiveTab>('vault');
  const [navDirection, setNavDirection] = useState<'right' | 'left' | 'lift'>('lift');
  const [isTabLoading, setIsTabLoading] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [openPinSetupOnSettings, setOpenPinSetupOnSettings] = useState(false);
  const tabTimerRef = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const [starterCleared, setStarterCleared] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STARTER_CLEARED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    loadNotificationPref()
  );
  const [notifPermission, setNotifPermission] = useState<BrowserNotifPermission>(() =>
    getNotificationPermission()
  );

  // Local security lock state (starts locked if enabled!)
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() =>
    loadSecurityConfig()
  );
  const [isLocked, setIsLocked] = useState<boolean>(() => loadSecurityConfig().enabled);

  const [toast, setToast] = useState<string>('');

  const showToast = (message: string) => {
    setToast(message);
  };

  // Subscribe to Firebase Auth readiness and current user
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setAccountProfile(null);
      }
    });
    return unsubscribe;
  }, []);

  // Load owner-only Firestore user profile when authenticated
  const userUid = currentUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !userUid) return;
    let active = true;
    void fetchUserAccountProfile(userUid)
      .then((profile) => {
        if (active && profile) {
          setAccountProfile(profile);
        }
      })
      .catch(() => {
        // Error already logged by handleFirestoreError; keep auth usable
      });
    return () => {
      active = false;
    };
  }, [authReady, userUid]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Clear pending tab transition skeleton timer on unmount
  useEffect(() => {
    return () => {
      if (tabTimerRef.current !== null) {
        window.clearTimeout(tabTimerRef.current);
      }
    };
  }, []);

  // Persist documents to localStorage whenever they change
  useEffect(() => {
    const result = saveDocumentsToStorage(documents);
    if (!result.ok && result.quotaError) {
      showToast('Storage almost full. Try removing old scan images or exporting a backup.');
    }
  }, [documents]);

  // Persist Add / Scan drafts separately so they never appear in Vault or Alerts
  useEffect(() => {
    const result = saveDraftsToStorage(drafts);
    if (!result.ok && result.quotaError) {
      showToast('Storage almost full. Try removing old draft scans.');
    }
  }, [drafts]);

  // Lock automatically when tab/app is minimized or backgrounded
  useEffect(() => {
    if (!securityConfig.enabled || !securityConfig.lockOnBackground) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setIsLocked(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [securityConfig.enabled, securityConfig.lockOnBackground]);

  // Prevent background scrolling while lock screen overlay is visible
  useEffect(() => {
    if (!isLocked || !securityConfig.enabled) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLocked, securityConfig.enabled]);

  const alertsCount = useMemo(() => getActiveAlertsCount(documents), [documents]);
  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) ?? null,
    [documents, selectedDocId]
  );

  const triggerTabSkeleton = (durationMs = TAB_SKELETON_MS) => {
    if (tabTimerRef.current !== null) {
      window.clearTimeout(tabTimerRef.current);
    }
    setIsTabLoading(true);
    tabTimerRef.current = window.setTimeout(() => {
      setIsTabLoading(false);
      tabTimerRef.current = null;
    }, durationMs);
  };

  const scrollMainToTop = () => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  };

  const navigateTab = (nextTab: ActiveTab) => {
    if (!selectedDocId && nextTab === activeTab) {
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (selectedDocId) {
      setSelectedDocId(null);
      setNavDirection('left');
    } else {
      setNavDirection(TAB_ORDER[nextTab] > TAB_ORDER[activeTab] ? 'right' : 'left');
    }
    setActiveTab(nextTab);
    scrollMainToTop();
    triggerTabSkeleton();
  };

  const openDocumentDetail = (id: string) => {
    setNavDirection('right');
    setSelectedDocId(id);
    scrollMainToTop();
    triggerTabSkeleton(220);
  };

  const closeDocumentDetail = () => {
    setNavDirection('left');
    setSelectedDocId(null);
    scrollMainToTop();
    triggerTabSkeleton(200);
  };

  const handleSaveNewDocument = (doc: VaultDocument) => {
    if (tabTimerRef.current !== null) {
      window.clearTimeout(tabTimerRef.current);
      tabTimerRef.current = null;
    }
    setIsTabLoading(false);
    setDocuments((prev) => [doc, ...prev]);
    setNavDirection('left');
    setActiveTab('vault');
    setSelectedDocId(null);
    scrollMainToTop();
    showToast(`Saved "${doc.name}" to your vault.`);
  };

  const handleSaveDraft = (draft: VaultDocument) => {
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === draft.id);
      return exists ? prev.map((d) => (d.id === draft.id ? draft : d)) : [draft, ...prev];
    });
    showToast(`Saved "${draft.name}" as a draft in Add / Scan.`);
  };

  const handleDeleteDraft = (id: string) => {
    const removed = drafts.find((d) => d.id === id);
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    if (removed) {
      showToast(`Deleted draft "${removed.name}".`);
    }
  };

  const handleCompleteDraft = (doc: VaultDocument, draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
    handleSaveNewDocument(doc);
  };

  const handleUpdateDocument = (updated: VaultDocument) => {
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleDeleteDocument = (id: string) => {
    const removed = documents.find((d) => d.id === id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setSelectedDocId(null);
    if (removed) {
      showToast(`Deleted "${removed.name}".`);
    }
  };

  const handleClearStarters = () => {
    markStarterCleared();
    setStarterCleared(true);
    setDocuments((prev) => prev.filter((d) => !d.isStarter));
    setSelectedDocId((curr) => {
      const target = documents.find((d) => d.id === curr);
      return target?.isStarter ? null : curr;
    });
    showToast('Starter items cleared.');
  };

  const handleRestoreStarters = () => {
    try {
      window.localStorage.removeItem(STARTER_CLEARED_KEY);
    } catch {
      // ignore
    }
    setStarterCleared(false);
    setDocuments(buildStarterDocuments());
    showToast('Loaded sample Indian starter documents.');
  };

  const handleClearAll = () => {
    markStarterCleared();
    setStarterCleared(true);
    setDocuments([]);
    setSelectedDocId(null);
    showToast('All documents removed from this device.');
  };

  const handleEnableNotifications = async () => {
    const permission = await requestNotificationPermission();
    setNotifPermission(permission);
    if (permission === 'granted') {
      setNotificationsEnabled(true);
      saveNotificationPref(true);
      sendExpiryDigestNotification(documents);
      showToast('Browser reminders enabled.');
    } else if (permission === 'denied') {
      setNotificationsEnabled(false);
      saveNotificationPref(false);
      showToast('Notifications blocked in browser settings.');
    }
  };

  const handleSendTestNotification = () => {
    const sent = sendExpiryDigestNotification(documents);
    if (sent) {
      showToast('Reminder notification sent.');
    } else {
      showToast('Could not send notification in this browser.');
    }
  };

  const handleUpdateSecurity = (next: SecurityConfig) => {
    setSecurityConfig(next);
    saveSecurityConfig(next);
    if (!next.enabled) {
      setIsLocked(false);
    }
  };

  const handleLockOrSetupPin = () => {
    if (securityConfig.enabled) {
      setIsLocked(true);
    } else {
      setOpenPinSetupOnSettings(true);
      setShowSettings(true);
    }
  };

  const handleImportBackup = (
    payload: VaultBackupPayload,
    mode: 'replace' | 'merge'
  ) => {
    const { vaultDocs, draftDocs } = splitDraftDocuments(payload.data.documents);
    if (draftDocs.length > 0) {
      setDrafts((prev) => mergeDocuments(prev, draftDocs));
    }
    if (mode === 'replace') {
      setDocuments(vaultDocs);
      setSelectedDocId(null);
      if (payload.data.starterCleared) {
        markStarterCleared();
        setStarterCleared(true);
      }
      setNotificationsEnabled(payload.data.notificationsEnabled);
      saveNotificationPref(payload.data.notificationsEnabled);
      showToast(
        `Restored ${vaultDocs.length} document${vaultDocs.length === 1 ? '' : 's'}${draftDocs.length > 0 ? ` and ${draftDocs.length} draft${draftDocs.length === 1 ? '' : 's'} to Add / Scan` : ''}.`
      );
    } else {
      setDocuments((prev) => mergeDocuments(prev, vaultDocs));
      showToast(
        `Merged ${vaultDocs.length} backup document${vaultDocs.length === 1 ? '' : 's'}${draftDocs.length > 0 ? ` and ${draftDocs.length} draft${draftDocs.length === 1 ? '' : 's'} to Add / Scan` : ''}.`
      );
    }
  };

  const handleSignOut = async () => {
    if (tabTimerRef.current !== null) {
      window.clearTimeout(tabTimerRef.current);
      tabTimerRef.current = null;
    }
    setIsTabLoading(false);
    setShowSettings(false);
    setSelectedDocId(null);
    setActiveTab('vault');
    await signOut(auth);
  };

  const hasStarterItems = documents.some((d) => d.isStarter);

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#F2E5D0] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#5A3E2B]">
          <Loader2 className="h-6 w-6 animate-spin text-[#D5851F]" aria-hidden="true" />
          <span className="text-xs font-medium text-[#765B48]">Loading DocuTrack Vault...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        onAuthenticated={({ displayName, isNew }) => {
          showToast(
            isNew
              ? `Account created${displayName ? `, welcome ${displayName}` : ''}.`
              : `Welcome back${displayName ? `, ${displayName}` : ''}.`
          );
        }}
      />
    );
  }

  const derivedProvider =
    accountProfile?.authProvider ??
    (currentUser.providerData.some((p) => p.providerId === 'google.com')
      ? 'google'
      : 'password');

  const desktopTitle = selectedDoc
    ? selectedDoc.name
    : activeTab === 'scan'
      ? 'Add / Scan Document'
      : activeTab === 'alerts'
        ? 'Alerts'
        : 'Vault';

  return (
    <div className="fixed inset-0 bg-[#F2E5D0] flex overflow-hidden">
      {/* Desktop / Tablet Sidebar Navigation */}
      <DesktopSidebar
        activeTab={selectedDoc ? 'vault' : activeTab}
        alertsCount={alertsCount}
        securityEnabled={securityConfig.enabled}
        accountName={accountProfile?.displayName ?? currentUser.displayName}
        accountEmail={currentUser.email}
        onTabChange={navigateTab}
        onLockNow={handleLockOrSetupPin}
        onOpenSettings={() => {
          setOpenPinSetupOnSettings(false);
          setShowSettings(true);
        }}
      />

      <div className="relative flex-1 min-w-0 h-full bg-[#F2E5D0] flex flex-col overflow-hidden">
        {/* Mobile-only static top header */}
        <header className="md:hidden shrink-0 z-30 h-14 px-4 bg-[#5A3E2B] border-b border-[#473021] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateTab('vault')}
            className="flex items-center gap-2 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] rounded-lg py-1"
          >
            <span className="h-7 w-7 rounded-lg bg-[#D5851F] text-[#3D2818] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-[#FAF6EE] whitespace-nowrap truncate">
              DocuTrack<span className="text-[#D5851F]">.</span> Vault
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {hasStarterItems && !selectedDoc && activeTab === 'vault' && (
              <button
                type="button"
                onClick={handleClearStarters}
                className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium text-[#F2E5D0]/85 hover:text-[#FAF6EE] hover:bg-[#473021] whitespace-nowrap shrink-0 transition-colors"
              >
                Clear starters
              </button>
            )}
            {securityConfig.enabled && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label="Lock vault now"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[#D5851F] hover:text-[#FAF6EE] hover:bg-[#473021] transition-colors"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Open settings"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-[#F2E5D0]/85 hover:text-[#D5851F] hover:bg-[#473021] transition-colors"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Desktop / Tablet top workspace bar */}
        <header className="hidden md:flex shrink-0 z-30 h-16 px-6 lg:px-8 bg-[#FAF6EE] border-b border-[#DFC7A4] items-center justify-between gap-6">
          <div className="min-w-0 flex items-center gap-2">
            {selectedDoc ? (
              <>
                <button
                  type="button"
                  onClick={closeDocumentDetail}
                  className="text-sm font-medium text-[#765B48] hover:text-[#5A3E2B] whitespace-nowrap shrink-0 transition-colors"
                >
                  Vault
                </button>
                <span className="text-[#DFC7A4]" aria-hidden="true">/</span>
                <h1 className="text-base font-semibold tracking-tight text-[#5A3E2B] truncate">
                  {selectedDoc.name}
                </h1>
              </>
            ) : (
              <h1 className="text-lg font-semibold tracking-tight text-[#5A3E2B] whitespace-nowrap">
                {desktopTitle}
              </h1>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {hasStarterItems && !selectedDoc && activeTab === 'vault' && (
              <button
                type="button"
                onClick={handleClearStarters}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#DFC7A4] bg-[#FAF6EE] hover:bg-[#F2E5D0] text-xs font-medium text-[#765B48] hover:text-[#5A3E2B] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
              >
                Clear starters
              </button>
            )}
            {!selectedDoc && activeTab !== 'scan' && (
              <button
                type="button"
                onClick={() => navigateTab('scan')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
              >
                <Plus className="h-4 w-4 text-[#D5851F]" aria-hidden="true" />
                <span>Add Document</span>
              </button>
            )}
          </div>
        </header>

        {/* Independently scrollable main area with smooth transitions & skeleton loading */}
        <main ref={mainRef} className="flex-1 min-h-0 app-scroll">
          <div className="w-full max-w-5xl mx-auto md:px-6 lg:px-8 md:py-5">
            <div
              key={`${selectedDoc ? `detail-${selectedDoc.id}` : `tab-${activeTab}`}-${isTabLoading ? 'skeleton' : 'ready'}`}
              className={
                isTabLoading
                  ? navDirection === 'right'
                    ? 'tab-enter-right'
                    : navDirection === 'left'
                      ? 'tab-enter-left'
                      : 'view-enter-lift'
                  : 'view-enter-lift'
              }
            >
              {isTabLoading ? (
                <TabSkeleton
                  variant={
                    selectedDoc
                      ? 'detail'
                      : activeTab === 'scan'
                        ? 'scan'
                        : activeTab === 'alerts'
                          ? 'alerts'
                          : 'vault'
                  }
                />
              ) : selectedDoc ? (
                <DocumentDetailView
                  doc={selectedDoc}
                  onBack={closeDocumentDetail}
                  onUpdate={handleUpdateDocument}
                  onDelete={handleDeleteDocument}
                />
              ) : activeTab === 'scan' ? (
                <ScanAddView
                  drafts={drafts}
                  onSaveDocument={handleSaveNewDocument}
                  onSaveDraft={handleSaveDraft}
                  onDeleteDraft={handleDeleteDraft}
                  onCompleteDraft={handleCompleteDraft}
                  onCancel={() => navigateTab('vault')}
                />
              ) : activeTab === 'alerts' ? (
                <AlertsView
                  documents={documents}
                  notifPermission={notifPermission}
                  onEnableNotifications={handleEnableNotifications}
                  onSendTestNotification={handleSendTestNotification}
                  onSelectDocument={openDocumentDetail}
                />
              ) : (
                <VaultDashboard
                  documents={documents}
                  onSelectDocument={openDocumentDetail}
                  onStartAdd={() => navigateTab('scan')}
                />
              )}
            </div>
          </div>
        </main>

        {/* Mobile-only static bottom nav */}
        <div className="md:hidden shrink-0">
          <BottomNav
            activeTab={selectedDoc ? 'vault' : activeTab}
            alertsCount={alertsCount}
            onTabChange={navigateTab}
          />
        </div>

        {/* Settings modal */}
        {showSettings && (
          <SettingsModal
            documents={documents}
            starterCleared={starterCleared}
            notificationsEnabled={notificationsEnabled}
            notifPermission={notifPermission}
            securityConfig={securityConfig}
            initialPinAction={openPinSetupOnSettings ? 'setup' : 'none'}
            onClose={() => {
              setShowSettings(false);
              setOpenPinSetupOnSettings(false);
            }}
            onClearStarters={handleClearStarters}
            onRestoreStarters={handleRestoreStarters}
            onClearAll={handleClearAll}
            onEnableNotifications={handleEnableNotifications}
            onSendTestNotification={handleSendTestNotification}
            onUpdateSecurity={handleUpdateSecurity}
            onLockNow={() => setIsLocked(true)}
            onImportBackup={handleImportBackup}
            onShowToast={showToast}
            accountEmail={currentUser.email}
            accountName={accountProfile?.displayName ?? currentUser.displayName}
            authProvider={derivedProvider}
            onSignOut={handleSignOut}
          />
        )}

        {/* Toast banner */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:right-6 md:translate-x-0 z-50 w-[calc(100%-2rem)] max-w-[380px] bg-[#5A3E2B] border border-[#D5851F]/50 text-[#FAF6EE] text-xs font-medium px-4 py-3 rounded-xl shadow-lg text-center md:text-left"
          >
            {toast}
          </div>
        )}

        {/* Lock screen overlay */}
        {isLocked && securityConfig.enabled && (
          <LockScreen
            config={securityConfig}
            onUnlock={() => setIsLocked(false)}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthErrorBoundary>
      <VaultApp />
    </AuthErrorBoundary>
  );
}
