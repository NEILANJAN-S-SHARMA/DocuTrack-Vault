import type { VaultDocument } from '../types';
import { addDaysIso, isUnverifiedDraft } from './dates';
import { getDefaultChecklist } from './renewals';

export const STORAGE_KEY = 'docutrack_vault_documents_v1';
export const DRAFTS_STORAGE_KEY = 'docutrack_vault_drafts_v1';
export const STARTER_CLEARED_KEY = 'docutrack_vault_starter_cleared_v1';
export const NOTIF_PREF_KEY = 'docutrack_vault_notifications_v1';

export function splitDraftDocuments(docs: VaultDocument[]): {
  vaultDocs: VaultDocument[];
  draftDocs: VaultDocument[];
} {
  const vaultDocs: VaultDocument[] = [];
  const draftDocs: VaultDocument[] = [];
  for (const doc of docs) {
    if (isUnverifiedDraft(doc)) {
      draftDocs.push(doc);
    } else {
      vaultDocs.push(doc);
    }
  }
  return { vaultDocs, draftDocs };
}

export function loadDraftsFromStorage(): VaultDocument[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as VaultDocument[];
  } catch {
    return [];
  }
}

export function saveDraftsToStorage(drafts: VaultDocument[]): { ok: boolean; quotaError?: boolean } {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    return { ok: true };
  } catch {
    return { ok: false, quotaError: true };
  }
}

export function buildStarterDocuments(baseDate: Date = new Date()): VaultDocument[] {
  const nowIso = baseDate.toISOString();
  return [
    {
      id: 'starter-kolkata-metro',
      name: 'Kolkata Metro Smart Card',
      category: 'Cards',
      owner: 'Self',
      expiryDate: addDaysIso(5, baseDate),
      issuerNote: 'Blue & Green Line commuter pass',
      reminders: { days30: true, days7: true, days1: true, backup7Day: false },
      checklist: getDefaultChecklist('Kolkata Metro Smart Card', 'Cards'),
      isStarter: true,
      createdAt: nowIso,
    },
    {
      id: 'starter-driving-licence',
      name: 'Driving Licence',
      category: 'Official IDs',
      owner: 'Self',
      expiryDate: addDaysIso(22, baseDate),
      issuerNote: 'LMV / MCWG · Parivahan renewal',
      reminders: { days30: true, days7: true, days1: true, backup7Day: false },
      checklist: getDefaultChecklist('Driving Licence', 'Official IDs'),
      isStarter: true,
      createdAt: nowIso,
    },
    {
      id: 'starter-indian-passport',
      name: 'Indian Passport',
      category: 'Official IDs',
      owner: 'Self',
      expiryDate: addDaysIso(248, baseDate),
      issuerNote: 'Republic of India · Regular booklet',
      reminders: { days30: true, days7: true, days1: true, backup7Day: false },
      checklist: getDefaultChecklist('Indian Passport', 'Official IDs'),
      isStarter: true,
      createdAt: nowIso,
    },
  ];
}

export function loadDocumentsFromStorage(): VaultDocument[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const starterCleared = window.localStorage.getItem(STARTER_CLEARED_KEY) === 'true';

    if (raw === null) {
      if (starterCleared) return [];
      const starters = buildStarterDocuments();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(starters));
      return starters;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as VaultDocument[];
  } catch {
    return [];
  }
}

export function saveDocumentsToStorage(docs: VaultDocument[]): { ok: boolean; quotaError?: boolean } {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
    return { ok: true };
  } catch {
    return { ok: false, quotaError: true };
  }
}

export function markStarterCleared(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STARTER_CLEARED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

export function loadNotificationPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(NOTIF_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveNotificationPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIF_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}
