export type DocumentCategory = 'Cards' | 'Official IDs' | 'Insurance' | 'Academic';

export type FilterCategory = 'All' | 'Expiring Soon' | DocumentCategory;

export type ExpiryStatus = 'expired' | 'urgent' | 'soon' | 'valid' | 'draft';

export type OcrConfidence = 'high' | 'medium' | 'low';

export const OWNER_PRESETS = ['Self', 'Dad', 'Mom', 'Spouse'] as const;

export interface ReminderSettings {
  days30: boolean;
  days7: boolean;
  days1: boolean;
  backup7Day: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  isCustom?: boolean;
}

export interface VaultDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  owner?: string;
  expiryDate: string; // YYYY-MM-DD (empty when saved as unverified draft)
  issuerNote?: string;
  thumbnailDataUrl?: string;
  fileMimeType?: string;
  fileName?: string;
  reminders: ReminderSettings;
  checklist: ChecklistItem[];
  isStarter?: boolean;
  createdAt: string;
  lastRenewedAt?: string;
  ocrConfidence?: OcrConfidence;
  ocrReason?: string;
  verifiedByUser?: boolean;
  isUnverifiedDraft?: boolean;
}

export interface OcrApiResponse {
  documentName: string;
  category: DocumentCategory;
  expiryDate: string | null;
  confidence: OcrConfidence;
  reason: string;
}

export interface PortalLink {
  label: string;
  url: string;
  description: string;
}

export interface ExpiryInfo {
  daysRemaining: number;
  status: ExpiryStatus;
  label: string;
  shortLabel: string;
  needsAttention: boolean;
}

export type ActiveTab = 'vault' | 'scan' | 'alerts';
