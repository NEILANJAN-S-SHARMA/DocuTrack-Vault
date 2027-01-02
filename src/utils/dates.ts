import type {
  ExpiryInfo,
  ExpiryStatus,
  ReminderSettings,
  VaultDocument,
} from '../types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Returns YYYY-MM-DD for a Date using local calendar fields (avoids UTC offset bugs).
 */
export function toLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds a whole number of days to a local calendar date and returns YYYY-MM-DD.
 */
export function addDaysIso(daysFromNow: number, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + daysFromNow);
  return toLocalIsoDate(d);
}

/**
 * Strictly validates YYYY-MM-DD and returns a local midnight Date, or null if invalid.
 */
export function parseIsoDate(isoDate: string): Date | null {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Computes exact whole calendar days remaining from `now` until `expiryDate`.
 */
export function getDaysRemaining(expiryDate: string, now: Date = new Date()): number {
  const target = parseIsoDate(expiryDate);
  if (!target) return 0;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY);
}

export function getExpiryStatus(daysRemaining: number): ExpiryStatus {
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= 7) return 'urgent';
  if (daysRemaining <= 30) return 'soon';
  return 'valid';
}

export function getExpiryInfo(expiryDate: string, now: Date = new Date()): ExpiryInfo {
  const daysRemaining = getDaysRemaining(expiryDate, now);
  const status = getExpiryStatus(daysRemaining);

  let label: string;
  let shortLabel: string;

  if (daysRemaining < -1) {
    const abs = Math.abs(daysRemaining);
    label = `Expired ${abs} days ago`;
    shortLabel = `${abs}d overdue`;
  } else if (daysRemaining === -1) {
    label = 'Expired yesterday';
    shortLabel = '1d overdue';
  } else if (daysRemaining === 0) {
    label = 'Expires today';
    shortLabel = 'Today';
  } else if (daysRemaining === 1) {
    label = 'Expires in 1 day';
    shortLabel = '1d left';
  } else {
    label = `Expires in ${daysRemaining} days`;
    shortLabel = `${daysRemaining}d left`;
  }

  return {
    daysRemaining,
    status,
    label,
    shortLabel,
    needsAttention: daysRemaining <= 30,
  };
}

export function formatReadableDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return 'Invalid date';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function isUnverifiedDraft(
  doc: Pick<VaultDocument, 'expiryDate' | 'isUnverifiedDraft'>
): boolean {
  return Boolean(doc.isUnverifiedDraft && !parseIsoDate(doc.expiryDate));
}

export function getDocumentExpiryInfo(
  doc: Pick<VaultDocument, 'expiryDate' | 'isUnverifiedDraft'>,
  now: Date = new Date()
): ExpiryInfo {
  if (isUnverifiedDraft(doc)) {
    return {
      daysRemaining: 0,
      status: 'draft',
      label: 'Unverified Draft',
      shortLabel: 'Draft',
      needsAttention: true,
    };
  }
  return getExpiryInfo(doc.expiryDate, now);
}

export function sortByNearestExpiry(docs: VaultDocument[], now: Date = new Date()): VaultDocument[] {
  const getSortKey = (doc: VaultDocument): number =>
    isUnverifiedDraft(doc) ? 7.5 : getDaysRemaining(doc.expiryDate, now);

  return [...docs].sort((a, b) => {
    const da = getSortKey(a);
    const db = getSortKey(b);
    if (da !== db) return da - db;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Determines whether a document should appear in the active Alerts feed based on
 * its live days remaining and enabled reminder preferences.
 */
export function getActiveAlertTrigger(
  reminders: ReminderSettings,
  daysRemaining: number
): { active: boolean; reason: string; urgency: ExpiryStatus } {
  if (daysRemaining < 0) {
    return {
      active: true,
      reason: 'Document has expired — renew promptly',
      urgency: 'expired',
    };
  }
  if (daysRemaining === 0) {
    return {
      active: true,
      reason: 'Expires today',
      urgency: 'urgent',
    };
  }
  if (daysRemaining <= 1 && reminders.days1) {
    return {
      active: true,
      reason: '1-day reminder window active',
      urgency: 'urgent',
    };
  }
  if (daysRemaining <= 7 && (reminders.days7 || reminders.backup7Day)) {
    return {
      active: true,
      reason: reminders.backup7Day && !reminders.days7
        ? '7-day backup alert active'
        : '7-day reminder window active',
      urgency: 'urgent',
    };
  }
  if (daysRemaining <= 30 && reminders.days30) {
    return {
      active: true,
      reason: '30-day reminder window active',
      urgency: 'soon',
    };
  }
  return {
    active: false,
    reason: '',
    urgency: getExpiryStatus(daysRemaining),
  };
}

export function getDocumentAlertTrigger(
  doc: Pick<VaultDocument, 'expiryDate' | 'isUnverifiedDraft' | 'reminders'>,
  now: Date = new Date()
): { active: boolean; reason: string; urgency: ExpiryStatus } {
  if (isUnverifiedDraft(doc)) {
    if (doc.reminders.backup7Day) {
      return {
        active: true,
        reason: '7-day backup alert — add expiry date to verify',
        urgency: 'draft',
      };
    }
    return {
      active: false,
      reason: '',
      urgency: 'draft',
    };
  }
  return getActiveAlertTrigger(doc.reminders, getDaysRemaining(doc.expiryDate, now));
}

export function canSaveScannedForm(params: {
  name: string;
  expiryDate: string;
  requiresVerification: boolean;
  userConfirmed: boolean;
}): { valid: boolean; error?: string } {
  if (!params.name.trim()) {
    return { valid: false, error: 'Please enter a document name.' };
  }
  if (!parseIsoDate(params.expiryDate)) {
    return { valid: false, error: 'Please enter a valid expiry date.' };
  }
  if (params.requiresVerification && !params.userConfirmed) {
    return {
      valid: false,
      error: 'Please confirm that you verified the document details before saving.',
    };
  }
  return { valid: true };
}

export function canSaveUnverifiedDraft(params: {
  name: string;
  needsVerification?: boolean;
  backup7Day: boolean;
}): { valid: boolean; error?: string } {
  if (params.needsVerification && !params.backup7Day) {
    return {
      valid: false,
      error: 'Enable the 7-day backup alert to save as an unverified draft.',
    };
  }
  if (!params.name.trim()) {
    return {
      valid: false,
      error: 'Please enter a document name before saving this draft.',
    };
  }
  return { valid: true };
}
