import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  PenLine,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { OWNER_PRESETS, type DocumentCategory, type OcrConfidence, type VaultDocument } from '../types';
import {
  canSaveScannedForm,
  canSaveUnverifiedDraft,
  toLocalIsoDate,
} from '../utils/dates';
import { prepareFileForVault, validateUploadFile } from '../utils/imageUtils';
import { analyzeDocumentWithGemini } from '../utils/ocrClient';
import { getDefaultChecklist } from '../utils/renewals';
import { CategoryIcon } from './CategoryIcon';
import { StatusBadge } from './StatusBadge';

interface ScanAddViewProps {
  drafts: VaultDocument[];
  onSaveDocument: (doc: VaultDocument) => void;
  onSaveDraft: (draft: VaultDocument) => void;
  onDeleteDraft: (id: string) => void;
  onCompleteDraft: (doc: VaultDocument, draftId: string) => void;
  onCancel: () => void;
}

const CATEGORIES: DocumentCategory[] = ['Cards', 'Official IDs', 'Insurance', 'Academic'];

type Mode = 'choose' | 'manual';

export function ScanAddView({
  drafts,
  onSaveDocument,
  onSaveDraft,
  onDeleteDraft,
  onCompleteDraft,
  onCancel,
}: ScanAddViewProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>('choose');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Uploaded file preview state (preserved even if OCR fails!)
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');
  const [fileName, setFileName] = useState('');

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Official IDs');
  const [owner, setOwner] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [issuerNote, setIssuerNote] = useState('');
  const [days30, setDays30] = useState(true);
  const [days7, setDays7] = useState(true);
  const [days1, setDays1] = useState(true);
  const [backup7Day, setBackup7Day] = useState(false);

  // OCR review & Case A / Case B recovery state
  const [ocrConfidence, setOcrConfidence] = useState<OcrConfidence | undefined>(undefined);
  const [ocrReason, setOcrReason] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [userConfirmed, setUserConfirmed] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [formError, setFormError] = useState('');

  const clearAttachment = () => {
    setThumbnailDataUrl('');
    setFileMimeType('');
    setFileName('');
    setOcrConfidence(undefined);
    setOcrReason('');
    setNeedsVerification(false);
    setUserConfirmed(false);
    setUploadError('');
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const resetForm = () => {
    setEditingDraftId(null);
    setThumbnailDataUrl('');
    setFileMimeType('');
    setFileName('');
    setName('');
    setCategory('Official IDs');
    setOwner('');
    setExpiryDate('');
    setIssuerNote('');
    setDays30(true);
    setDays7(true);
    setDays1(true);
    setBackup7Day(false);
    setOcrConfidence(undefined);
    setOcrReason('');
    setNeedsVerification(false);
    setUserConfirmed(false);
    setUploadError('');
    setFormError('');
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openDraftForCompletion = (draft: VaultDocument) => {
    setEditingDraftId(draft.id);
    setThumbnailDataUrl(draft.thumbnailDataUrl ?? '');
    setFileMimeType(draft.fileMimeType ?? '');
    setFileName(draft.fileName ?? '');
    setName(draft.name);
    setCategory(draft.category);
    setOwner(draft.owner ?? '');
    setExpiryDate(draft.expiryDate ?? '');
    setIssuerNote(draft.issuerNote ?? '');
    setDays30(draft.reminders.days30);
    setDays7(draft.reminders.days7);
    setDays1(draft.reminders.days1);
    setBackup7Day(draft.reminders.backup7Day);
    setOcrConfidence(draft.ocrConfidence);
    setOcrReason(draft.ocrReason ?? '');
    const requiresVerify = draft.ocrConfidence === 'low' || !draft.expiryDate;
    setNeedsVerification(requiresVerify);
    setUserConfirmed(false);
    setUploadError('');
    setFormError('');
    setMode('manual');
    window.setTimeout(() => dateInputRef.current?.focus(), 100);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setFormError('');
    setOcrReason('');
    setOcrConfidence(undefined);
    setNeedsVerification(false);
    setUserConfirmed(false);

    // Case B: Invalid file type or oversized file
    const validationError = validateUploadFile(file);
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    setIsScanning(true);
    setMode('manual');

    try {
      const prepared = await prepareFileForVault(file);
      setThumbnailDataUrl(prepared.thumbnailDataUrl);
      setFileMimeType(prepared.mimeType);
      setFileName(prepared.fileName);

      // Call real server-side Gemini Vision OCR
      const result = await analyzeDocumentWithGemini({
        mimeType: prepared.mimeType,
        base64Data: prepared.base64ForOcr,
        fileName: prepared.fileName,
      });

      if (result.documentName) setName(result.documentName);
      setCategory(result.category);
      setOcrConfidence(result.confidence);
      setOcrReason(result.reason);

      if (result.expiryDate) {
        setExpiryDate(result.expiryDate);
      } else {
        setExpiryDate('');
      }

      // Case A: Blurry, glare-heavy, unreadable, low confidence, or missing date
      if (result.confidence === 'low' || !result.expiryDate) {
        setNeedsVerification(true);
        setBackup7Day(true);
        setUserConfirmed(false);
        setTimeout(() => dateInputRef.current?.focus(), 120);
      } else {
        setNeedsVerification(false);
        setUserConfirmed(true);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not analyze this file. You can still enter details manually.';
      setUploadError(msg);
      // Keep thumbnail preview intact for Case B recovery!
    } finally {
      setIsScanning(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const check = canSaveScannedForm({
      name,
      expiryDate,
      requiresVerification: needsVerification,
      userConfirmed,
    });
    if (!check.valid) {
      setFormError(check.error ?? 'Please review the required fields.');
      if (!expiryDate) dateInputRef.current?.focus();
      return;
    }

    const trimmedName = name.trim();
    const doc: VaultDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      category,
      owner: owner.trim().slice(0, 40) || undefined,
      expiryDate,
      issuerNote: issuerNote.trim() || undefined,
      thumbnailDataUrl: thumbnailDataUrl || undefined,
      fileMimeType: fileMimeType || undefined,
      fileName: fileName || undefined,
      reminders: {
        days30,
        days7,
        days1,
        backup7Day,
      },
      checklist: getDefaultChecklist(trimmedName, category),
      createdAt: new Date().toISOString(),
      ocrConfidence,
      ocrReason: ocrReason || undefined,
      verifiedByUser: needsVerification ? userConfirmed : undefined,
      isUnverifiedDraft: false,
    };

    if (editingDraftId) {
      onCompleteDraft(doc, editingDraftId);
      resetForm();
      setMode('choose');
      return;
    }

    onSaveDocument(doc);
  };

  const handleSaveAsDraft = () => {
    setFormError('');
    const draftName = name.trim() || fileName.replace(/\.[^.]+$/, '').trim();
    const check = canSaveUnverifiedDraft({
      name: draftName,
      needsVerification,
      backup7Day,
    });
    if (!check.valid) {
      setFormError(check.error ?? 'Could not save draft.');
      if (!draftName) nameInputRef.current?.focus();
      return;
    }

    const draft: VaultDocument = {
      id: editingDraftId ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: draftName.slice(0, 120),
      category,
      owner: owner.trim().slice(0, 40) || undefined,
      expiryDate: '',
      issuerNote: issuerNote.trim() || undefined,
      thumbnailDataUrl: thumbnailDataUrl || undefined,
      fileMimeType: fileMimeType || undefined,
      fileName: fileName || undefined,
      reminders: {
        days30,
        days7,
        days1,
        backup7Day: true,
      },
      checklist: getDefaultChecklist(draftName, category),
      createdAt: new Date().toISOString(),
      ocrConfidence,
      ocrReason: ocrReason || undefined,
      verifiedByUser: false,
      isUnverifiedDraft: true,
    };

    onSaveDraft(draft);
    resetForm();
    setMode('choose');
  };

  const canDraftSave = !isScanning && (!needsVerification || backup7Day);

  const isSaveDisabled =
    isScanning ||
    !name.trim() ||
    !expiryDate ||
    (needsVerification && !userConfirmed);

  const isPdf = fileMimeType === 'application/pdf';

  return (
    <div className={`px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-4 ${mode === 'manual' ? 'max-w-2xl mx-auto' : 'max-w-3xl mx-auto'}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#5A3E2B] tracking-tight md:hidden">
            {mode === 'choose' ? 'Add Document' : 'Review & Save'}
          </h2>
          <p className="text-xs text-[#765B48] mt-0.5">
            {mode === 'choose'
              ? 'Scan a card or PDF to auto-fill expiry details'
              : 'Verify the expiry date and reminder schedule'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (mode === 'manual') {
              resetForm();
              setMode('choose');
            } else {
              onCancel();
            }
          }}
          className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#EBD8BB]"
        >
          {mode === 'manual' ? 'Back' : 'Cancel'}
        </button>
      </div>

      {/* Hidden inputs for real camera capture & file picker */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*,application/pdf"
        capture="environment"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        className="sr-only"
        aria-label="Capture document with camera"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        className="sr-only"
        aria-label="Upload document image or PDF"
      />

      {/* Error banner (Case B: Invalid file, oversized file, or OCR failure) */}
      {uploadError && (
        <div
          role="alert"
          className="bg-[#FBF1E3] border border-[#D5851F] rounded-2xl p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#D5851F] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#5A3E2B]">Scan could not be completed</p>
              <p className="text-xs text-[#8F5610] mt-0.5 leading-relaxed">{uploadError}</p>
            </div>
          </div>
          {mode !== 'manual' && (
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setTimeout(() => dateInputRef.current?.focus(), 80);
              }}
              className="w-full min-h-[40px] rounded-xl bg-[#FAF6EE] border border-[#E9C18A] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0] transition-colors"
            >
              Enter manually instead
            </button>
          )}
        </div>
      )}

      {/* Upload / Scan Option Picker + Saved Drafts (kept exclusively inside Add / Scan) */}
      {mode === 'choose' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 md:gap-5 items-stretch">
            <div className="md:col-span-7 bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-5 md:p-7 text-center space-y-4 flex flex-col justify-center">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FBF1E3] border border-[#E9C18A] text-[#8F5610] flex items-center justify-center">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm md:text-base font-semibold text-[#5A3E2B]">
                  Scan card or upload PDF
                </h3>
                <p className="text-xs md:text-sm text-[#765B48] mt-1 leading-relaxed max-w-sm mx-auto">
                  Supports Indian passports, driving licences, metro cards, insurance policies, and student IDs up to 8 MB.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
                >
                  <Camera className="h-4 w-4 text-[#D5851F]" aria-hidden="true" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#FAF6EE] border border-[#DFC7A4] hover:border-[#D5851F] hover:bg-[#F2E5D0] text-[#5A3E2B] text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
                >
                  <Upload className="h-4 w-4 text-[#8F5610]" aria-hidden="true" />
                  <span>Upload File / PDF</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-5 bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-5 md:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-2 text-center md:text-left">
                <div className="mx-auto md:mx-0 h-11 w-11 rounded-2xl bg-[#FBF1E3] border border-[#E9C18A] text-[#D5851F] hidden md:flex items-center justify-center">
                  <PenLine className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hidden md:block text-base font-semibold text-[#5A3E2B]">
                  Enter manually
                </h3>
                <p className="hidden md:block text-sm text-[#765B48] leading-relaxed">
                  Prefer typing details yourself? Add the document name, category, expiry date, and reminder preferences directly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setMode('manual');
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#F2E5D0] md:bg-[#FAF6EE] border border-[#DFC7A4] hover:border-[#D5851F] hover:bg-[#FBF1E3]/70 text-sm font-medium text-[#5A3E2B] flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
              >
                <PenLine className="h-4 w-4 text-[#D5851F]" aria-hidden="true" />
                <span>Manual Entry</span>
              </button>
            </div>
          </div>

          {drafts.length > 0 && (
            <section
              aria-labelledby="scan-drafts-heading"
              data-testid="add-scan-drafts"
              className="space-y-2.5 pt-1"
            >
              <div className="flex items-center justify-between px-0.5">
                <h3
                  id="scan-drafts-heading"
                  className="text-sm font-semibold text-[#92400E] tracking-tight"
                >
                  Saved Drafts
                </h3>
                <span className="text-xs font-medium text-[#765B48] tabular-nums">
                  {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}
                </span>
              </div>

              <div className="space-y-2.5">
                {drafts.map((draft) => {
                  const draftIsPdf = draft.fileMimeType === 'application/pdf';
                  const hasThumb = Boolean(draft.thumbnailDataUrl && !draftIsPdf);
                  return (
                    <div
                      key={draft.id}
                      className="bg-[#FAF6EE] border border-dashed border-[#D97706] rounded-2xl p-3.5 flex items-start gap-3"
                    >
                      {hasThumb ? (
                        <img
                          src={draft.thumbnailDataUrl}
                          alt={`${draft.name} draft preview`}
                          className="h-11 w-11 rounded-xl object-cover border border-[#DFC7A4] shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="h-11 w-11 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                          {draftIsPdf ? (
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <CategoryIcon category={draft.category} className="h-5 w-5" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#5A3E2B] truncate">
                          {draft.name}
                        </p>
                        <p className="text-xs text-[#765B48] mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>{draft.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>Date pending</span>
                          {draft.reminders.backup7Day && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>7-day backup alert</span>
                            </>
                          )}
                        </p>
                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          <StatusBadge
                            status="draft"
                            label={draft.ocrConfidence === 'low' ? 'Unverified Draft' : 'Draft'}
                            compact
                          />
                          {draft.owner?.trim() && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#DFC7A4] bg-[#F2E5D0]/85 px-1.5 py-0.5 text-[11px] font-medium text-[#5A3E2B] leading-4 max-w-[110px] truncate">
                              <User className="h-3 w-3 text-[#8F5610] shrink-0" aria-hidden="true" />
                              <span className="truncate">{draft.owner.trim()}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDraftForCompletion(draft)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          Add Date
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDraft(draft.id)}
                          aria-label={`Delete draft ${draft.name}`}
                          className="h-9 w-9 rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Scanning Indicator + Form */}
      {mode === 'manual' && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Attached preview card (always kept on Case B error!) */}
          {(thumbnailDataUrl || fileName) && (
            <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-3 flex items-center gap-3">
              {thumbnailDataUrl && !isPdf ? (
                <img
                  src={thumbnailDataUrl}
                  alt="Uploaded document preview"
                  className="h-16 w-16 rounded-xl object-cover border border-[#DFC7A4] shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] flex items-center justify-center text-[#8F5610] shrink-0">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#5A3E2B] truncate">
                  {fileName || 'Attached scan'}
                </p>
                <p className="text-[11px] text-[#765B48] mt-0.5">
                  {isScanning
                    ? 'Reading document with Vision OCR...'
                    : thumbnailDataUrl
                      ? 'Saved with this document record'
                      : 'File too large to store preview; details kept'}
                </p>
                {!isScanning && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 text-[11px] font-medium text-[#8F5610] hover:underline"
                  >
                    Replace file
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={clearAttachment}
                aria-label="Remove attached scan"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#F2E5D0] shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Live OCR scanning progress card */}
          {isScanning && (
            <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 flex items-center gap-3">
              <Loader2 className="h-5 w-5 text-[#D5851F] animate-spin shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[#5A3E2B]">Scanning document...</p>
                <p className="text-xs text-[#765B48] mt-0.5">
                  Extracting document name, category, and expiry date.
                </p>
              </div>
            </div>
          )}

          {/* Case A: Low confidence / missing date amber warning banner */}
          {!isScanning && needsVerification && (
            <div
              role="alert"
              data-testid="low-confidence-banner"
              className="bg-[#FBF1E3] border border-[#D5851F] rounded-2xl p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="h-4 w-4 text-[#D5851F] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-[#5A3E2B]">
                    Could not reliably read expiry date
                  </p>
                  <p className="text-xs text-[#8F5610] mt-0.5 leading-relaxed">
                    {ocrReason ||
                      'Glare, blur, or missing date detected. Enter or verify the expiry date manually before saving.'}
                  </p>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-[#E9C18A] cursor-pointer">
                <span className="text-xs font-medium text-[#5A3E2B]">
                  Enable 7-day backup alert
                </span>
                <input
                  type="checkbox"
                  checked={backup7Day}
                  onChange={(e) => setBackup7Day(e.target.checked)}
                  className="h-4 w-4 accent-[#5A3E2B] rounded"
                />
              </label>
            </div>
          )}

          {/* High / medium confidence confirmation notice */}
          {!isScanning && !needsVerification && ocrConfidence && (
            <div className="bg-[#FBF1E3] border border-[#D5851F]/60 rounded-2xl p-3 flex items-start gap-2.5">
              <CheckCircle2
                className="h-4 w-4 text-[#8F5610] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-[#78460C]">
                  Details extracted ({ocrConfidence} confidence)
                </p>
                <p className="text-xs text-[#8F5610] mt-0.5 leading-relaxed">{ocrReason}</p>
              </div>
            </div>
          )}

          {/* Form fields */}
          <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-4">
            {!thumbnailDataUrl && !isScanning && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-[#D5851F]/70 hover:border-[#5A3E2B] text-xs font-medium text-[#8F5610] hover:text-[#5A3E2B] flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Attach a photo or PDF scan (optional)</span>
              </button>
            )}

            <div>
              <label
                htmlFor="doc-name"
                className="block text-xs font-medium text-[#5A3E2B] mb-1.5"
              >
                Document Name
              </label>
              <input
                ref={nameInputRef}
                id="doc-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., HDFC Health Insurance, Metro Smart Card"
                disabled={isScanning}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25"
              />
            </div>

            <div>
              <label
                htmlFor="doc-category"
                className="block text-xs font-medium text-[#5A3E2B] mb-1.5"
              >
                Category
              </label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                disabled={isScanning}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="doc-owner"
                className="block text-xs font-medium text-[#5A3E2B] mb-1.5"
              >
                Owner (optional)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {OWNER_PRESETS.map((preset) => {
                  const selected = owner.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={isScanning}
                      onClick={() => setOwner(selected ? '' : preset)}
                      className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
                        selected
                          ? 'bg-[#5A3E2B] text-[#FAF6EE] border-[#5A3E2B]'
                          : 'bg-[#F2E5D0]/70 text-[#5A3E2B] border-[#DFC7A4] hover:border-[#D5851F]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <input
                id="doc-owner"
                type="text"
                maxLength={40}
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="e.g., Self, Dad, Mom"
                disabled={isScanning}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25"
              />
            </div>

            <div>
              <label
                htmlFor="doc-expiry"
                className={`block text-xs font-medium mb-1.5 ${
                  needsVerification ? 'text-[#8F5610]' : 'text-[#5A3E2B]'
                }`}
              >
                Expiry Date {needsVerification ? '(required — please verify)' : ''}
              </label>
              <input
                ref={dateInputRef}
                id="doc-expiry"
                type="date"
                value={expiryDate}
                min="1990-01-01"
                max="2100-12-31"
                onChange={(e) => setExpiryDate(e.target.value)}
                disabled={isScanning}
                className={`w-full h-11 px-3.5 rounded-xl text-sm text-[#5A3E2B] tabular-nums focus:outline-none ${
                  needsVerification
                    ? 'bg-[#FBF1E3]/70 border-2 border-[#D5851F] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/30'
                    : 'bg-[#F2E5D0]/60 border border-[#DFC7A4] focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25'
                }`}
              />
              {!expiryDate && !needsVerification && (
                <p className="mt-1 text-[11px] text-[#765B48]">
                  Today is {toLocalIsoDate()}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="doc-note"
                className="block text-xs font-medium text-[#5A3E2B] mb-1.5"
              >
                Issuer or Note (optional)
              </label>
              <input
                id="doc-note"
                type="text"
                value={issuerNote}
                onChange={(e) => setIssuerNote(e.target.value)}
                placeholder="e.g., Policy ending 4921, Semester 5 pass"
                disabled={isScanning}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25"
              />
            </div>

            {/* Reminder Toggles */}
            <fieldset className="pt-2 border-t border-[#DFC7A4] space-y-2">
              <legend className="text-xs font-medium text-[#5A3E2B] mb-1">
                Reminders
              </legend>
              {[
                { label: '30 days before expiry', checked: days30, set: setDays30 },
                { label: '7 days before expiry', checked: days7, set: setDays7 },
                { label: '1 day before expiry', checked: days1, set: setDays1 },
              ].map((item) => (
                <label
                  key={item.label}
                  className="flex items-center justify-between gap-2 min-h-[36px] cursor-pointer"
                >
                  <span className="text-sm text-[#5A3E2B]">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="h-4 w-4 accent-[#5A3E2B] rounded"
                  />
                </label>
              ))}
            </fieldset>
          </div>

          {/* Case A explicit confirmation checkbox */}
          {needsVerification && !isScanning && (
            <label className="flex items-start gap-2.5 bg-[#FAF6EE] border border-[#E9C18A] rounded-2xl p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={userConfirmed}
                onChange={(e) => setUserConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#5A3E2B] rounded shrink-0"
              />
              <span className="text-xs text-[#5A3E2B] leading-relaxed">
                I have checked the document name and expiry date against the original card or file.
              </span>
            </label>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-[#8F5610] px-1">
              {formError}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={isSaveDisabled}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] disabled:bg-[#DFC7A4] disabled:text-[#3D2818] disabled:cursor-not-allowed text-[#FAF6EE] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
            >
              {needsVerification ? 'Verify & Save' : 'Save to Vault'}
            </button>

            {canDraftSave && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleSaveAsDraft}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-dashed border-[#D97706] text-[#92400E] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
                >
                  {needsVerification ? 'Save as Unverified Draft' : 'Save as Draft'}
                </button>
                <p className="text-[11px] text-center text-[#765B48]">
                  Saves this draft right here in Add / Scan so you can add the expiry date later.
                </p>
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
