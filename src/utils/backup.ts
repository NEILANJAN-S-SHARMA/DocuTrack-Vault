import type { ChecklistItem, DocumentCategory, ReminderSettings, VaultDocument } from '../types';
import { parseIsoDate, toLocalIsoDate } from './dates';
import { getDefaultChecklist } from './renewals';

export const BACKUP_FORMAT = 'docutrack-vault-backup';
export const BACKUP_VERSION = 1;

export interface VaultBackupPayload {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: {
    documents: VaultDocument[];
    starterCleared: boolean;
    notificationsEnabled: boolean;
  };
}

const VALID_CATEGORIES = new Set<DocumentCategory>([
  'Cards',
  'Official IDs',
  'Insurance',
  'Academic',
]);

export function buildBackupPayload(params: {
  documents: VaultDocument[];
  starterCleared: boolean;
  notificationsEnabled: boolean;
  now?: Date;
}): VaultBackupPayload {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: (params.now ?? new Date()).toISOString(),
    data: {
      documents: params.documents,
      starterCleared: params.starterCleared,
      notificationsEnabled: params.notificationsEnabled,
    },
  };
}

export function downloadBackupJson(payload: VaultBackupPayload): string {
  const dateStamp = toLocalIsoDate(new Date());
  const fileName = `docutrack-vault-backup-${dateStamp}.json`;
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return fileName;
}

function sanitizeReminders(raw: unknown): ReminderSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<ReminderSettings>;
  return {
    days30: obj.days30 !== false,
    days7: obj.days7 !== false,
    days1: obj.days1 !== false,
    backup7Day: Boolean(obj.backup7Day),
  };
}

function sanitizeChecklist(raw: unknown, name: string, category: DocumentCategory): ChecklistItem[] {
  if (!Array.isArray(raw)) {
    return getDefaultChecklist(name, category);
  }
  const items: ChecklistItem[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (entry && typeof entry === 'object') {
      const candidate = entry as Partial<ChecklistItem>;
      if (typeof candidate.label === 'string' && candidate.label.trim()) {
        items.push({
          id:
            typeof candidate.id === 'string' && candidate.id.trim()
              ? candidate.id
              : `step-${i + 1}`,
          label: candidate.label.trim().slice(0, 220),
          done: Boolean(candidate.done),
          isCustom: Boolean(candidate.isCustom),
        });
      }
    }
  }
  return items.length > 0 ? items : getDefaultChecklist(name, category);
}

export function parseBackupJson(rawText: string): {
  ok: true;
  payload: VaultBackupPayload;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'That file is not valid JSON. Choose a DocuTrack Vault backup file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file structure is invalid.' };
  }

  const root = parsed as Record<string, unknown>;
  let rawDocs: unknown;
  let starterCleared = true;
  let notificationsEnabled = false;
  let exportedAt = new Date().toISOString();

  if (root.format === BACKUP_FORMAT && root.data && typeof root.data === 'object') {
    const dataObj = root.data as Record<string, unknown>;
    rawDocs = dataObj.documents;
    starterCleared = Boolean(dataObj.starterCleared);
    notificationsEnabled = Boolean(dataObj.notificationsEnabled);
    if (typeof root.exportedAt === 'string') {
      exportedAt = root.exportedAt;
    }
  } else if (Array.isArray(root.documents)) {
    rawDocs = root.documents;
  } else if (Array.isArray(parsed)) {
    rawDocs = parsed;
  } else {
    return {
      ok: false,
      error: 'Unrecognized backup format. Export a fresh JSON backup from DocuTrack Vault.',
    };
  }

  if (!Array.isArray(rawDocs)) {
    return { ok: false, error: 'Backup file does not contain a valid documents list.' };
  }

  const documents: VaultDocument[] = [];
  for (let i = 0; i < rawDocs.length; i += 1) {
    const entry = rawDocs[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: `Document entry #${i + 1} in backup is malformed.` };
    }
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const expiryDate = typeof obj.expiryDate === 'string' ? obj.expiryDate.trim() : '';
    const isDraft = obj.isUnverifiedDraft === true;
    if (!name || (!isDraft && !parseIsoDate(expiryDate)) || (expiryDate && !parseIsoDate(expiryDate))) {
      return {
        ok: false,
        error: `Document entry #${i + 1} is missing a valid name or YYYY-MM-DD expiry date.`,
      };
    }

    const rawCat = typeof obj.category === 'string' ? obj.category : 'Official IDs';
    const category: DocumentCategory = VALID_CATEGORIES.has(rawCat as DocumentCategory)
      ? (rawCat as DocumentCategory)
      : 'Official IDs';

    const doc: VaultDocument = {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `restored-${Date.now()}-${i}`,
      name: name.slice(0, 120),
      category,
      expiryDate,
      reminders: sanitizeReminders(obj.reminders),
      checklist: sanitizeChecklist(obj.checklist, name, category),
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt
          ? obj.createdAt
          : new Date().toISOString(),
    };

    if (typeof obj.owner === 'string' && obj.owner.trim()) {
      doc.owner = obj.owner.trim().slice(0, 40);
    }
    if (isDraft && !parseIsoDate(expiryDate)) {
      doc.isUnverifiedDraft = true;
    }
    if (typeof obj.issuerNote === 'string' && obj.issuerNote.trim()) {
      doc.issuerNote = obj.issuerNote.trim().slice(0, 160);
    }
    if (
      typeof obj.thumbnailDataUrl === 'string' &&
      obj.thumbnailDataUrl.startsWith('data:')
    ) {
      doc.thumbnailDataUrl = obj.thumbnailDataUrl;
    }
    if (typeof obj.fileMimeType === 'string' && obj.fileMimeType.trim()) {
      doc.fileMimeType = obj.fileMimeType.trim();
    }
    if (typeof obj.fileName === 'string' && obj.fileName.trim()) {
      doc.fileName = obj.fileName.trim();
    }
    if (typeof obj.lastRenewedAt === 'string' && obj.lastRenewedAt.trim()) {
      doc.lastRenewedAt = obj.lastRenewedAt.trim();
    }
    if (obj.isStarter === true) {
      doc.isStarter = true;
    }
    if (
      obj.ocrConfidence === 'high' ||
      obj.ocrConfidence === 'medium' ||
      obj.ocrConfidence === 'low'
    ) {
      doc.ocrConfidence = obj.ocrConfidence;
    }
    if (typeof obj.ocrReason === 'string' && obj.ocrReason.trim()) {
      doc.ocrReason = obj.ocrReason.trim();
    }
    if (obj.verifiedByUser === true) {
      doc.verifiedByUser = true;
    }

    documents.push(doc);
  }

  return {
    ok: true,
    payload: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt,
      data: {
        documents,
        starterCleared,
        notificationsEnabled,
      },
    },
  };
}

export function mergeDocuments(
  existing: VaultDocument[],
  incoming: VaultDocument[]
): VaultDocument[] {
  const byId = new Map<string, VaultDocument>();
  for (const doc of existing) {
    byId.set(doc.id, doc);
  }
  for (const doc of incoming) {
    byId.set(doc.id, doc);
  }
  return Array.from(byId.values());
}
