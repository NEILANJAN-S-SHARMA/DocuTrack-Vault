import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  PenLine,
  Upload,
  X,
} from 'lucide-react';
import type { DocumentCategory, OcrConfidence, VaultDocument } from '../types';
import { canSaveScannedForm, toLocalIsoDate } from '../utils/dates';
import { prepareFileForVault, validateUploadFile } from '../utils/imageUtils';
import { analyzeDocumentWithGemini } from '../utils/ocrClient';
import { getDefaultChecklist } from '../utils/renewals';

interface ScanAddViewProps {
  onSaveDocument: (doc: VaultDocument) => void;
  onCancel: () => void;
}

const CATEGORIES: DocumentCategory[] = ['Cards', 'Official IDs', 'Insurance', 'Academic'];

type Mode = 'choose' | 'manual';

export function ScanAddView({ onSaveDocument, onCancel }: ScanAddViewProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>('choose');
  const [isScanning, setIsScanning] = useState(false);

  // Uploaded file preview state (preserved even if OCR fails!)
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');
  const [fileName, setFileName] = useState('');

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Official IDs');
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
    };

    onSaveDocument(doc);
  };

  const isSaveDisabled =
    isScanning ||
    !name.trim() ||
    !expiryDate ||
    (needsVerification && !userConfirmed);

  const isPdf = fileMimeType === 'application/pdf';

  return (
    <div className="px-4 pt-3 pb-8 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#111827] tracking-tight">
            {mode === 'choose' ? 'Add Document' : 'Review & Save'}
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {mode === 'choose'
              ? 'Scan a card or PDF to auto-fill expiry details'
              : 'Verify the expiry date and reminder schedule'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]"
        >
          Cancel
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
          className="bg-red-50 border border-red-200 rounded-2xl p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-red-800">Scan could not be completed</p>
              <p className="text-xs text-red-700 mt-0.5 leading-relaxed">{uploadError}</p>
            </div>
          </div>
          {mode !== 'manual' && (
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setTimeout(() => dateInputRef.current?.focus(), 80);
              }}
              className="w-full min-h-[40px] rounded-xl bg-white border border-red-200 text-xs font-medium text-red-800 hover:bg-red-100/50 transition-colors"
            >
              Enter manually instead
            </button>
          )}
        </div>
      )}

      {/* Upload / Scan Option Picker */}
      {mode === 'choose' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#1B4D3E]/[0.08] text-[#1B4D3E] flex items-center justify-center">
              <Camera className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">
                Scan card or upload PDF
              </h3>
              <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                Supports Indian passports, driving licences, metro cards, insurance policies, and student IDs up to 8 MB.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#1B4D3E]/40 text-[#111827] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="h-4 w-4 text-[#4B5563]" aria-hidden="true" />
                <span>Upload Image or PDF</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setMode('manual');
              setUploadError('');
            }}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#1B4D3E]/40 text-sm font-medium text-[#111827] flex items-center justify-center gap-2 transition-colors"
          >
            <PenLine className="h-4 w-4 text-[#1B4D3E]" aria-hidden="true" />
            <span>Manual Entry</span>
          </button>
        </div>
      )}

      {/* Scanning Indicator + Form */}
      {mode === 'manual' && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Attached preview card (always kept on Case B error!) */}
          {(thumbnailDataUrl || fileName) && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3 flex items-center gap-3">
              {thumbnailDataUrl && !isPdf ? (
                <img
                  src={thumbnailDataUrl}
                  alt="Uploaded document preview"
                  className="h-16 w-16 rounded-xl object-cover border border-[#E5E7EB] shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-center text-[#1B4D3E] shrink-0">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#111827] truncate">
                  {fileName || 'Attached scan'}
                </p>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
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
                    className="mt-1 text-[11px] font-medium text-[#1B4D3E] hover:underline"
                  >
                    Replace file
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={clearAttachment}
                aria-label="Remove attached scan"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Live OCR scanning progress card */}
          {isScanning && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center gap-3">
              <Loader2 className="h-5 w-5 text-[#1B4D3E] animate-spin shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[#111827]">Scanning document...</p>
                <p className="text-xs text-[#6B7280] mt-0.5">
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
              className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="h-4 w-4 text-amber-800 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-amber-900">
                    Could not reliably read expiry date
                  </p>
                  <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                    {ocrReason ||
                      'Glare, blur, or missing date detected. Enter or verify the expiry date manually before saving.'}
                  </p>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-amber-200/80 cursor-pointer">
                <span className="text-xs font-medium text-amber-900">
                  Enable 7-day backup alert
                </span>
                <input
                  type="checkbox"
                  checked={backup7Day}
                  onChange={(e) => setBackup7Day(e.target.checked)}
                  className="h-4 w-4 accent-[#1B4D3E] rounded"
                />
              </label>
            </div>
          )}

          {/* High / medium confidence confirmation notice */}
          {!isScanning && !needsVerification && ocrConfidence && (
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 flex items-start gap-2.5">
              <CheckCircle2
                className="h-4 w-4 text-[#1B4D3E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-[#1B4D3E]">
                  Details extracted ({ocrConfidence} confidence)
                </p>
                <p className="text-xs text-[#1B4D3E]/85 mt-0.5 leading-relaxed">{ocrReason}</p>
              </div>
            </div>
          )}

          {/* Form fields */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
            {!thumbnailDataUrl && !isScanning && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-[#D1D5DB] hover:border-[#1B4D3E]/50 text-xs font-medium text-[#4B5563] hover:text-[#1B4D3E] flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Attach a photo or PDF scan (optional)</span>
              </button>
            )}

            <div>
              <label
                htmlFor="doc-name"
                className="block text-xs font-medium text-[#374151] mb-1.5"
              >
                Document Name
              </label>
              <input
                id="doc-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., HDFC Health Insurance, Metro Smart Card"
                disabled={isScanning}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15"
              />
            </div>

            <div>
              <label
                htmlFor="doc-category"
                className="block text-xs font-medium text-[#374151] mb-1.5"
              >
                Category
              </label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                disabled={isScanning}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:bg-white focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15"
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
                htmlFor="doc-expiry"
                className={`block text-xs font-medium mb-1.5 ${
                  needsVerification ? 'text-amber-900' : 'text-[#374151]'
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
                className={`w-full h-11 px-3.5 rounded-xl text-sm text-[#111827] tabular-nums focus:outline-none ${
                  needsVerification
                    ? 'bg-amber-50/60 border-2 border-amber-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-300/40'
                    : 'bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15'
                }`}
              />
              {!expiryDate && !needsVerification && (
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Today is {toLocalIsoDate()}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="doc-note"
                className="block text-xs font-medium text-[#374151] mb-1.5"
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
                className="w-full h-11 px-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15"
              />
            </div>

            {/* Reminder Toggles */}
            <fieldset className="pt-2 border-t border-[#E5E7EB] space-y-2">
              <legend className="text-xs font-medium text-[#374151] mb-1">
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
                  <span className="text-sm text-[#374151]">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="h-4 w-4 accent-[#1B4D3E] rounded"
                  />
                </label>
              ))}
            </fieldset>
          </div>

          {/* Case A explicit confirmation checkbox */}
          {needsVerification && !isScanning && (
            <label className="flex items-start gap-2.5 bg-white border border-amber-200 rounded-2xl p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={userConfirmed}
                onChange={(e) => setUserConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1B4D3E] rounded shrink-0"
              />
              <span className="text-xs text-[#374151] leading-relaxed">
                I have checked the document name and expiry date against the original card or file.
              </span>
            </label>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 px-1">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSaveDisabled}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
          >
            {needsVerification ? 'Verify & Save' : 'Save to Vault'}
          </button>
        </form>
      )}
    </div>
  );
}
