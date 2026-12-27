export type DocumentCategory = 'Cards' | 'Official IDs' | 'Insurance' | 'Academic';

export type FilterCategory = 'All' | 'Expiring Soon' | DocumentCategory;

export type ExpiryStatus = 'expired' | 'urgent' | 'soon' | 'valid';

export type OcrConfidence = 'high' | 'medium' | 'low';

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
  expiryDate: string; // YYYY-MM-DD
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
