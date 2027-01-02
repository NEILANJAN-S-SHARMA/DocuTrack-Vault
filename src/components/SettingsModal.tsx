import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  Fingerprint,
  Lock,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { VaultDocument } from '../types';
import {
  buildBackupPayload,
  downloadBackupJson,
  parseBackupJson,
  type VaultBackupPayload,
} from '../utils/backup';
import { formatReadableDate } from '../utils/dates';
import type { BrowserNotifPermission } from '../utils/notifications';
import {
  generateSalt,
  hashPin,
  isPlatformAuthenticatorAvailable,
  isValidPinFormat,
  isWebAuthnSupported,
  registerBiometricCredential,
  verifyPin,
  type SecurityConfig,
} from '../utils/security';

interface SettingsModalProps {
  documents: VaultDocument[];
  starterCleared: boolean;
  notificationsEnabled: boolean;
  notifPermission: BrowserNotifPermission;
  securityConfig: SecurityConfig;
  onClose: () => void;
  onClearStarters: () => void;
  onRestoreStarters: () => void;
  onClearAll: () => void;
  onEnableNotifications: () => Promise<void>;
  onSendTestNotification: () => void;
  onUpdateSecurity: (next: SecurityConfig) => void;
  onLockNow: () => void;
  onImportBackup: (payload: VaultBackupPayload, mode: 'replace' | 'merge') => void;
  onShowToast: (message: string) => void;
  accountEmail?: string | null;
  accountName?: string | null;
  authProvider?: 'password' | 'google' | null;
  onSignOut: () => Promise<void>;
  initialPinAction?: PinAction;
}

type PinAction = 'none' | 'setup' | 'change' | 'disable';

export function SettingsModal({
  documents,
  starterCleared,
  notificationsEnabled,
  notifPermission,
  securityConfig,
  onClose,
  onClearStarters,
  onRestoreStarters,
  onClearAll,
  onEnableNotifications,
  onSendTestNotification,
  onUpdateSecurity,
  onLockNow,
  onImportBackup,
  onShowToast,
  accountEmail,
  accountName,
  authProvider,
  onSignOut,
  initialPinAction = 'none',
}: SettingsModalProps) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const securitySectionRef = useRef<HTMLElement>(null);

  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Security PIN flow state
  const [pinAction, setPinAction] = useState<PinAction>(initialPinAction);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [isSettingBiometrics, setIsSettingBiometrics] = useState(false);

  // Backup import state
  const [importError, setImportError] = useState('');
  const [pendingImport, setPendingImport] = useState<VaultBackupPayload | null>(null);

  const starterCount = documents.filter((d) => d.isStarter).length;
  const webAuthnSupported = isWebAuthnSupported();

  useEffect(() => {
    let active = true;
    void isPlatformAuthenticatorAvailable().then((avail) => {
      if (active) setBiometricsAvailable(avail);
    });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (initialPinAction === 'setup') {
      window.setTimeout(() => {
        securitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
    return () => {
      active = false;
      document.body.style.overflow = prevOverflow;
    };
  }, [initialPinAction]);

  const resetPinForm = () => {
    setPinAction('none');
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setSecurityError('');
  };

  const handleSavePinAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError('');

    if (pinAction === 'disable') {
      const ok = await verifyPin(currentPinInput, securityConfig);
      if (!ok) {
        setSecurityError('Current PIN is incorrect.');
        return;
      }
      onUpdateSecurity({
        enabled: false,
        pinHash: '',
        pinSalt: '',
        biometricsEnabled: false,
        credentialId: undefined,
        lockOnBackground: true,
      });
      resetPinForm();
      onShowToast('App security lock disabled.');
      return;
    }

    if (pinAction === 'change') {
      const ok = await verifyPin(currentPinInput, securityConfig);
      if (!ok) {
        setSecurityError('Current PIN is incorrect.');
        return;
      }
    }

    if (!isValidPinFormat(newPinInput)) {
      setSecurityError('PIN must be exactly 4 digits.');
      return;
    }
    if (newPinInput !== confirmPinInput) {
      setSecurityError('PIN entries do not match.');
      return;
    }

    const salt = generateSalt();
    const pinHash = await hashPin(newPinInput, salt);
    onUpdateSecurity({
      ...securityConfig,
      enabled: true,
      pinHash,
      pinSalt: salt,
      lockOnBackground: securityConfig.lockOnBackground !== false,
    });
    resetPinForm();
    onShowToast(pinAction === 'change' ? '4-digit PIN updated.' : 'Security lock enabled.');
  };

  const handleToggleBiometrics = async () => {
    setSecurityError('');
    if (!securityConfig.enabled) {
      setSecurityError('Set a 4-digit PIN first as a backup before enabling biometrics.');
      return;
    }

    if (securityConfig.biometricsEnabled) {
      onUpdateSecurity({
        ...securityConfig,
        biometricsEnabled: false,
        credentialId: undefined,
      });
      onShowToast('Biometric unlock turned off.');
      return;
    }

    setIsSettingBiometrics(true);
    try {
      const res = await registerBiometricCredential();
      if (!res.ok || !res.credentialId) {
        setSecurityError(res.error ?? 'Could not enable biometrics on this device.');
        return;
      }
      onUpdateSecurity({
        ...securityConfig,
        biometricsEnabled: true,
        credentialId: res.credentialId,
      });
      onShowToast('Biometric unlock enabled.');
    } finally {
      setIsSettingBiometrics(false);
    }
  };

  const handleExportBackup = () => {
    const payload = buildBackupPayload({
      documents,
      starterCleared,
      notificationsEnabled,
    });
    const fileName = downloadBackupJson(payload);
    onShowToast(`Exported ${documents.length} item${documents.length === 1 ? '' : 's'} to ${fileName}`);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError('');
    setPendingImport(null);

    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      setPendingImport(result.payload);
    } catch {
      setImportError('Could not read the selected backup file.');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-[#3D2818]/50 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full max-w-md max-h-[90dvh] bg-[#F2E5D0] rounded-t-3xl sm:rounded-2xl border border-[#DFC7A4] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#5A3E2B] border-b border-[#473021] shrink-0">
          <h2 id="settings-modal-title" className="text-base font-semibold text-[#FAF6EE]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-[#F2E5D0]/85 hover:text-[#D5851F] hover:bg-[#473021]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-6 space-y-4">
          {/* Account Section */}
          {accountEmail && (
            <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-[#FBF1E3] border border-[#E9C18A] text-[#8F5610] flex items-center justify-center shrink-0">
                  <User className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[#5A3E2B] truncate">
                    {accountName || 'DocuTrack Account'}
                  </h3>
                  <p className="text-xs text-[#765B48] truncate">
                    {accountEmail}
                    {authProvider ? ` · ${authProvider === 'google' ? 'Google' : 'Email'}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] hover:bg-[#EBD8BB] text-xs font-medium text-[#5A3E2B] flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5 text-[#5A3E2B]" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </section>
          )}

          {/* Security Lock Section */}
          <section ref={securitySectionRef} className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#FBF1E3] border border-[#E9C18A] text-[#D5851F] flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-[#5A3E2B]">Security Lock</h3>
                <p className="text-xs text-[#765B48] mt-0.5 leading-relaxed">
                  {securityConfig.enabled
                    ? 'Protected with a local 4-digit PIN when minimized or restarted.'
                    : 'Set a 4-digit PIN or biometrics to lock DocuTrack Vault on this device.'}
                </p>
              </div>
            </div>

            {pinAction === 'none' ? (
              <div className="space-y-2.5 pt-1">
                {!securityConfig.enabled ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetPinForm();
                      setPinAction('setup');
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-xs font-semibold transition-colors"
                  >
                    Set 4-Digit PIN
                  </button>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3 py-1">
                      <span className="text-xs font-medium text-[#5A3E2B]">
                        Auto-lock when minimized or closed
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={securityConfig.lockOnBackground}
                        aria-label="Auto-lock when minimized or closed"
                        onClick={() =>
                          onUpdateSecurity({
                            ...securityConfig,
                            lockOnBackground: !securityConfig.lockOnBackground,
                          })
                        }
                        className={`relative inline-flex items-center h-6 w-11 p-0.5 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
                          securityConfig.lockOnBackground ? 'bg-[#D5851F]' : 'bg-[#D9CEC5]'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-[#FAF6EE] shadow-sm transform transition-transform ${
                            securityConfig.lockOnBackground ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-1 border-t border-[#F2E5D0]">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#5A3E2B] flex items-center gap-1.5">
                          <Fingerprint className="h-3.5 w-3.5 text-[#D5851F]" aria-hidden="true" />
                          <span>Biometric Unlock</span>
                        </p>
                        <p className="text-[11px] text-[#765B48] mt-0.5">
                          {webAuthnSupported
                            ? biometricsAvailable
                              ? 'Use Face ID, Touch ID, or device fingerprint'
                              : 'Uses WebAuthn if your device supports platform unlock'
                            : 'Not supported in this browser — PIN remains active'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSettingBiometrics || !webAuthnSupported}
                        onClick={() => void handleToggleBiometrics()}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border shrink-0 transition-colors ${
                          securityConfig.biometricsEnabled
                            ? 'bg-[#D5851F]/22 border-[#D5851F]/55 text-[#78460C]'
                            : 'bg-[#F2E5D0] border-[#DFC7A4] text-[#5A3E2B] hover:bg-[#EBD8BB] disabled:opacity-50'
                        }`}
                      >
                        {isSettingBiometrics
                          ? 'Setting up...'
                          : securityConfig.biometricsEnabled
                            ? 'Enabled'
                            : 'Enable'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          resetPinForm();
                          setPinAction('change');
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#DFC7A4] bg-[#FAF6EE] hover:bg-[#F2E5D0] text-xs font-medium text-[#5A3E2B]"
                      >
                        Change PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLockNow();
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#D5851F]/55 bg-[#D5851F]/18 hover:bg-[#D5851F]/28 text-xs font-medium text-[#78460C]"
                      >
                        Lock Now
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetPinForm();
                        setPinAction('disable');
                      }}
                      className="w-full min-h-[36px] text-xs font-medium text-[#8F5610] hover:bg-[#FBF1E3] rounded-xl transition-colors"
                    >
                      Disable Security Lock
                    </button>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void handleSavePinAction(e)} className="space-y-3 pt-1">
                {(pinAction === 'change' || pinAction === 'disable') && (
                  <div>
                    <label
                      htmlFor="current-pin"
                      className="block text-xs font-medium text-[#5A3E2B] mb-1"
                    >
                      Current 4-digit PIN
                    </label>
                    <input
                      id="current-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={currentPinInput}
                      onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full h-10 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] tracking-[0.4em] tabular-nums focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
                    />
                  </div>
                )}

                {pinAction !== 'disable' && (
                  <>
                    <div>
                      <label
                        htmlFor="new-pin"
                        className="block text-xs font-medium text-[#5A3E2B] mb-1"
                      >
                        {pinAction === 'change' ? 'New 4-digit PIN' : 'Choose a 4-digit PIN'}
                      </label>
                      <input
                        id="new-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="••••"
                        className="w-full h-10 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] tracking-[0.4em] tabular-nums focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="confirm-pin"
                        className="block text-xs font-medium text-[#5A3E2B] mb-1"
                      >
                        Confirm 4-digit PIN
                      </label>
                      <input
                        id="confirm-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPinInput}
                        onChange={(e) =>
                          setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="••••"
                        className="w-full h-10 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] tracking-[0.4em] tabular-nums focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
                      />
                    </div>
                  </>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={resetPinForm}
                    className="flex-1 min-h-[40px] rounded-xl border border-[#DFC7A4] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`flex-1 min-h-[40px] rounded-xl text-xs font-semibold ${
                      pinAction === 'disable'
                        ? 'bg-[#D5851F] hover:bg-[#8F5610] hover:text-[#FAF6EE] text-[#3D2818]'
                        : 'bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE]'
                    }`}
                  >
                    {pinAction === 'disable'
                      ? 'Disable Lock'
                      : pinAction === 'change'
                        ? 'Update PIN'
                        : 'Save PIN'}
                  </button>
                </div>
              </form>
            )}

            {securityError && (
              <p role="alert" className="text-xs font-medium text-[#8F5610] flex items-start gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#D5851F]" aria-hidden="true" />
                <span>{securityError}</span>
              </p>
            )}
          </section>

          {/* Data Backup & Export Section */}
          <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#5A3E2B]">Backup & Export</h3>
              <p className="text-xs text-[#765B48] mt-0.5 leading-relaxed">
                Export your vault documents, scans, checklists, and reminder settings as a JSON file, or restore from an existing backup. PIN settings stay on this device.
              </p>
            </div>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
              className="sr-only"
              aria-label="Import backup JSON file"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[44px] px-3 rounded-xl border border-[#D5851F]/55 bg-[#D5851F]/18 hover:bg-[#D5851F]/28 text-[#78460C] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportError('');
                  importInputRef.current?.click();
                }}
                className="min-h-[44px] px-3 rounded-xl border border-[#DFC7A4] bg-[#FAF6EE] hover:bg-[#F2E5D0] text-[#5A3E2B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Upload className="h-3.5 w-3.5 text-[#D5851F]" aria-hidden="true" />
                <span>Import Backup</span>
              </button>
            </div>

            {importError && (
              <div
                role="alert"
                className="bg-[#FBF1E3] border border-[#D5851F] rounded-xl p-2.5 text-xs text-[#5A3E2B] flex items-start gap-2"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#D5851F]" aria-hidden="true" />
                <span>{importError}</span>
              </div>
            )}

            {pendingImport && (
              <div className="bg-[#FBF1E3] border border-[#D5851F]/55 rounded-xl p-3 space-y-2.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#8F5610] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#78460C]">
                      Backup ready to restore
                    </p>
                    <p className="text-[11px] text-[#8F5610] mt-0.5 tabular-nums">
                      Found {pendingImport.data.documents.length}{' '}
                      {pendingImport.data.documents.length === 1 ? 'document' : 'documents'} · Exported{' '}
                      {formatReadableDate(pendingImport.exportedAt.slice(0, 10))}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onImportBackup(pendingImport, 'merge');
                      setPendingImport(null);
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-[#FAF6EE] border border-[#D5851F]/65 text-xs font-medium text-[#78460C] hover:bg-[#EBD8BB]"
                  >
                    Merge Items
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onImportBackup(pendingImport, 'replace');
                      setPendingImport(null);
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-[#5A3E2B] hover:bg-[#473021] text-xs font-semibold text-[#FAF6EE]"
                  >
                    Replace Vault
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="w-full text-[11px] text-[#765B48] hover:text-[#5A3E2B] py-0.5"
                >
                  Cancel import
                </button>
              </div>
            )}
          </section>

          {/* Browser Reminders Section */}
          <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#FBF1E3] border border-[#E9C18A] text-[#D5851F] flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-[#5A3E2B]">Reminders</h3>
                <p className="text-xs text-[#765B48] mt-0.5">
                  {notifPermission === 'granted'
                    ? 'Browser notifications are enabled.'
                    : notifPermission === 'denied'
                      ? 'Notifications are blocked in your browser settings.'
                      : notifPermission === 'unsupported'
                        ? 'Push notifications unavailable in this browser.'
                        : 'Get notified when cards and IDs enter their reminder windows.'}
                </p>
              </div>
            </div>

            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={() => void onEnableNotifications()}
                className="w-full min-h-[40px] rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-xs font-semibold"
              >
                Enable Reminders
              </button>
            )}
            {notifPermission === 'granted' && (
              <button
                type="button"
                onClick={onSendTestNotification}
                className="w-full min-h-[38px] rounded-xl border border-[#DFC7A4] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
              >
                Send Reminder Preview
              </button>
            )}
          </section>

          {/* Starter Items & Vault Storage */}
          <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#5A3E2B]">Vault Data</h3>
              <span className="text-xs text-[#765B48] tabular-nums">
                {documents.length} saved
              </span>
            </div>

            {starterCount > 0 && (
              <button
                type="button"
                onClick={onClearStarters}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] hover:bg-[#EBD8BB] text-xs font-medium text-[#5A3E2B] flex items-center justify-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#5A3E2B]" aria-hidden="true" />
                <span>Clear starter items ({starterCount})</span>
              </button>
            )}

            {starterCount === 0 && documents.length === 0 && (
              <button
                type="button"
                onClick={onRestoreStarters}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] hover:bg-[#EBD8BB] text-xs font-medium text-[#5A3E2B] flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#8F5610]" aria-hidden="true" />
                <span>Load sample Indian documents</span>
              </button>
            )}

            {documents.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="w-full min-h-[38px] rounded-xl text-xs font-medium text-[#8F5610] hover:bg-[#FBF1E3] transition-colors"
              >
                Clear all documents
              </button>
            )}

            {confirmClearAll && (
              <div className="bg-[#FBF1E3] border border-[#D5851F] rounded-xl p-3 space-y-2">
                <p className="text-xs text-[#5A3E2B]">
                  Remove all {documents.length} documents from this device?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[36px] rounded-lg bg-[#FAF6EE] border border-[#E9C18A] text-xs font-medium text-[#5A3E2B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearAll();
                    }}
                    className="min-h-[36px] rounded-lg bg-[#D5851F] text-xs font-semibold text-[#3D2818]"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
