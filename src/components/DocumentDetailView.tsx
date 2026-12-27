import { useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  Camera,
  Check,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  PenLine,
  Plus,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { DocumentCategory, VaultDocument } from '../types';
import { formatReadableDate, getExpiryInfo, parseIsoDate } from '../utils/dates';
import { prepareFileForVault, triggerFileDownload, validateUploadFile } from '../utils/imageUtils';
import { analyzeDocumentWithGemini } from '../utils/ocrClient';
import { getOfficialPortals, resetChecklistItems } from '../utils/renewals';
import { CategoryIcon } from './CategoryIcon';
import { StatusBadge } from './StatusBadge';

interface DocumentDetailViewProps {
  doc: VaultDocument;
  onBack: () => void;
  onUpdate: (updated: VaultDocument) => void;
  onDelete: (id: string) => void;
}

const CATEGORIES: DocumentCategory[] = ['Cards', 'Official IDs', 'Insurance', 'Academic'];

export function DocumentDetailView({
  doc,
  onBack,
  onUpdate,
  onDelete,
}: DocumentDetailViewProps) {
  const renewFileRef = useRef<HTMLInputElement>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(doc.name);
  const [editCategory, setEditCategory] = useState<DocumentCategory>(doc.category);
  const [editExpiry, setEditExpiry] = useState(doc.expiryDate);
  const [editNote, setEditNote] = useState(doc.issuerNote ?? '');
  const [editError, setEditError] = useState('');

  const [newStepText, setNewStepText] = useState('');
  const [showZoom, setShowZoom] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Mark as Renewed modal
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [renewDate, setRenewDate] = useState('');
  const [renewError, setRenewError] = useState('');
  const [isRenewScanning, setIsRenewScanning] = useState(false);
  const [renewThumbnail, setRenewThumbnail] = useState('');
  const [renewMime, setRenewMime] = useState('');
  const [renewFileName, setRenewFileName] = useState('');

  const info = getExpiryInfo(doc.expiryDate);
  const portals = getOfficialPortals(doc.name, doc.category);
  const isPdf = doc.fileMimeType === 'application/pdf';
  const hasImagePreview = Boolean(doc.thumbnailDataUrl && !isPdf);

  const completedCount = doc.checklist.filter((item) => item.done).length;
  const totalCount = doc.checklist.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleToggleChecklist = (stepId: string) => {
    onUpdate({
      ...doc,
      checklist: doc.checklist.map((item) =>
        item.id === stepId ? { ...item, done: !item.done } : item
      ),
    });
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newStepText.trim();
    if (!label) return;
    onUpdate({
      ...doc,
      checklist: [
        ...doc.checklist,
        {
          id: `custom-${Date.now()}`,
          label,
          done: false,
          isCustom: true,
        },
      ],
    });
    setNewStepText('');
  };

  const handleRemoveStep = (stepId: string) => {
    onUpdate({
      ...doc,
      checklist: doc.checklist.filter((item) => item.id !== stepId),
    });
  };

  const handleToggleReminder = (key: keyof VaultDocument['reminders']) => {
    onUpdate({
      ...doc,
      reminders: {
        ...doc.reminders,
        [key]: !doc.reminders[key],
      },
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    if (!editName.trim()) {
      setEditError('Document name cannot be empty.');
      return;
    }
    if (!parseIsoDate(editExpiry)) {
      setEditError('Please choose a valid expiry date.');
      return;
    }
    onUpdate({
      ...doc,
      name: editName.trim(),
      category: editCategory,
      expiryDate: editExpiry,
      issuerNote: editNote.trim() || undefined,
    });
    setIsEditing(false);
  };

  const handleRenewScan = async (file: File | undefined) => {
    if (!file) return;
    setRenewError('');
    const err = validateUploadFile(file);
    if (err) {
      setRenewError(err);
      return;
    }
    setIsRenewScanning(true);
    try {
      const prepared = await prepareFileForVault(file);
      setRenewThumbnail(prepared.thumbnailDataUrl);
      setRenewMime(prepared.mimeType);
      setRenewFileName(prepared.fileName);

      const res = await analyzeDocumentWithGemini({
        mimeType: prepared.mimeType,
        base64Data: prepared.base64ForOcr,
        fileName: prepared.fileName,
      });
      if (res.expiryDate) {
        setRenewDate(res.expiryDate);
      } else {
        setRenewError(
          res.reason || 'Could not detect a new expiry date. Please enter it manually.'
        );
      }
    } catch (e) {
      setRenewError(
        e instanceof Error
          ? e.message
          : 'Could not scan renewal document. Enter the new expiry date manually.'
      );
    } finally {
      setIsRenewScanning(false);
      if (renewFileRef.current) renewFileRef.current.value = '';
    }
  };

  const handleConfirmRenew = (e: React.FormEvent) => {
    e.preventDefault();
    setRenewError('');
    if (!parseIsoDate(renewDate)) {
      setRenewError('Please enter a valid new expiry date.');
      return;
    }
    onUpdate({
      ...doc,
      expiryDate: renewDate,
      checklist: resetChecklistItems(doc.checklist),
      lastRenewedAt: new Date().toISOString(),
      thumbnailDataUrl: renewThumbnail || doc.thumbnailDataUrl,
      fileMimeType: renewMime || doc.fileMimeType,
      fileName: renewFileName || doc.fileName,
      ocrConfidence: undefined,
      ocrReason: undefined,
      verifiedByUser: true,
    });
    setShowRenewModal(false);
    setRenewDate('');
    setRenewThumbnail('');
    setRenewMime('');
    setRenewFileName('');
  };

  return (
    <div className="px-4 pt-3 pb-8 space-y-4">
      {/* Top back bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 rounded-lg text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setEditName(doc.name);
              setEditCategory(doc.category);
              setEditExpiry(doc.expiryDate);
              setEditNote(doc.issuerNote ?? '');
              setEditError('');
              setIsEditing((prev) => !prev);
            }}
            aria-label={isEditing ? 'Cancel editing' : 'Edit document'}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]"
          >
            {isEditing ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PenLine className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label={`Delete ${doc.name}`}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Document Summary / Edit Form */}
      {isEditing ? (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3.5"
        >
          <h2 className="text-sm font-semibold text-[#111827]">Edit Document Details</h2>
          <div>
            <label htmlFor="edit-name" className="block text-xs font-medium text-[#374151] mb-1">
              Document Name
            </label>
            <input
              id="edit-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm focus:outline-none focus:bg-white focus:border-[#1B4D3E]"
            />
          </div>
          <div>
            <label htmlFor="edit-cat" className="block text-xs font-medium text-[#374151] mb-1">
              Category
            </label>
            <select
              id="edit-cat"
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value as DocumentCategory)}
              className="w-full h-11 px-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm focus:outline-none focus:bg-white focus:border-[#1B4D3E]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-date" className="block text-xs font-medium text-[#374151] mb-1">
              Expiry Date
            </label>
            <input
              id="edit-date"
              type="date"
              value={editExpiry}
              onChange={(e) => setEditExpiry(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm tabular-nums focus:outline-none focus:bg-white focus:border-[#1B4D3E]"
            />
          </div>
          <div>
            <label htmlFor="edit-note" className="block text-xs font-medium text-[#374151] mb-1">
              Issuer or Note (optional)
            </label>
            <input
              id="edit-note"
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm focus:outline-none focus:bg-white focus:border-[#1B4D3E]"
            />
          </div>
          {editError && <p className="text-xs font-medium text-red-700">{editError}</p>}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="flex-1 min-h-[42px] rounded-xl border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-xs font-semibold text-white"
            >
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border ${
                info.status === 'expired' || info.status === 'urgent'
                  ? 'bg-red-50/70 border-red-100 text-red-700'
                  : info.status === 'soon'
                    ? 'bg-amber-50/70 border-amber-100 text-amber-800'
                    : 'bg-[#1B4D3E]/[0.06] border-[#1B4D3E]/10 text-[#1B4D3E]'
              }`}
            >
              <CategoryIcon category={doc.category} className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-semibold text-[#111827] leading-tight">
                {doc.name}
              </h1>
              <p className="text-xs text-[#6B7280] mt-1">
                {doc.category}
                {doc.issuerNote ? ` · ${doc.issuerNote}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E5E7EB]">
            <div>
              <p className="text-[11px] font-medium text-[#6B7280]">Valid until</p>
              <p className="text-base font-semibold text-[#111827] tabular-nums mt-0.5">
                {formatReadableDate(doc.expiryDate)}
              </p>
            </div>
            <StatusBadge status={info.status} label={info.label} />
          </div>

          <button
            type="button"
            onClick={() => {
              setRenewDate('');
              setRenewError('');
              setShowRenewModal(true);
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>Mark as Renewed</span>
          </button>
        </div>
      )}

      {/* Stored Digital Preview */}
      {doc.thumbnailDataUrl && (
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">Saved Scan</h2>
            <div className="flex items-center gap-1.5">
              {hasImagePreview && (
                <button
                  type="button"
                  onClick={() => setShowZoom(true)}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Zoom</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    doc.thumbnailDataUrl!,
                    doc.fileName || `${doc.name.toLowerCase().replace(/\s+/g, '-')}.${isPdf ? 'pdf' : 'jpg'}`
                  )
                }
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          {hasImagePreview ? (
            <button
              type="button"
              onClick={() => setShowZoom(true)}
              aria-label="Open enlarged document scan"
              className="w-full rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F9FAFB]"
            >
              <img
                src={doc.thumbnailDataUrl}
                alt={`${doc.name} digital scan`}
                className="w-full max-h-56 object-contain mx-auto"
                referrerPolicy="no-referrer"
              />
            </button>
          ) : (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 flex items-center gap-3">
              <FileText className="h-6 w-6 text-[#1B4D3E] shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#111827] truncate">
                  {doc.fileName || 'Document PDF'}
                </p>
                <p className="text-[11px] text-[#6B7280]">PDF attachment saved locally</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Reminder Toggles */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2.5">
        <h2 className="text-sm font-semibold text-[#111827]">Reminders</h2>
        <div className="divide-y divide-[#F3F4F6]">
          {[
            { key: 'days30' as const, label: '30 days before expiry' },
            { key: 'days7' as const, label: '7 days before expiry' },
            { key: 'days1' as const, label: '1 day before expiry' },
            ...(doc.reminders.backup7Day
              ? [{ key: 'backup7Day' as const, label: '7-day backup alert (low-confidence scan)' }]
              : []),
          ].map((item) => {
            const active = doc.reminders[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0.5"
              >
                <span className="text-sm text-[#374151]">{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={item.label}
                  onClick={() => handleToggleReminder(item.key)}
                  className={`relative inline-flex items-center h-6 w-11 p-0.5 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40 ${
                    active ? 'bg-[#1B4D3E]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform ${
                      active ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Renewal Checklist */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#111827]">Renewal Checklist</h2>
          <span className="text-xs font-medium text-[#6B7280] tabular-nums">
            {completedCount}/{totalCount} done
          </span>
        </div>

        {/* Minimal progress bar */}
        <div className="h-1.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#1B4D3E] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ul className="space-y-1.5">
          {doc.checklist.map((item) => (
            <li key={item.id} className="flex items-start gap-2 group">
              <button
                type="button"
                onClick={() => handleToggleChecklist(item.id)}
                className="flex-1 flex items-start gap-2.5 text-left py-2 px-2 -mx-2 rounded-xl hover:bg-[#F9FAFB] transition-colors"
              >
                <span
                  className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    item.done
                      ? 'bg-[#1B4D3E] border-[#1B4D3E] text-white'
                      : 'bg-white border-[#D1D5DB]'
                  }`}
                >
                  {item.done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
                </span>
                <span
                  className={`text-sm leading-snug ${
                    item.done ? 'line-through text-[#9CA3AF]' : 'text-[#1F2937]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
              {item.isCustom && (
                <button
                  type="button"
                  onClick={() => handleRemoveStep(item.id)}
                  aria-label={`Remove step ${item.label}`}
                  className="mt-1.5 h-8 w-8 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-red-700 hover:bg-red-50 shrink-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddStep} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={newStepText}
            onChange={(e) => setNewStepText(e.target.value)}
            placeholder="Add a custom renewal step..."
            aria-label="Add custom renewal step"
            className="flex-1 h-10 px-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#1B4D3E]"
          />
          <button
            type="submit"
            disabled={!newStepText.trim()}
            aria-label="Add step"
            className="h-10 w-10 rounded-xl bg-[#1B4D3E] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      {/* Official Indian Portals */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2.5">
        <h2 className="text-sm font-semibold text-[#111827]">Official Portals</h2>
        <div className="space-y-2">
          {portals.map((portal) => (
            <a
              key={portal.url}
              href={portal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E5E7EB] hover:border-[#1B4D3E]/40 hover:bg-[#F9FAFB] transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111827]">{portal.label}</p>
                <p className="text-xs text-[#6B7280] mt-0.5 truncate">{portal.description}</p>
              </div>
              <ExternalLink className="h-4 w-4 text-[#1B4D3E] shrink-0" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      {/* Zoom Lightbox */}
      {showZoom && doc.thumbnailDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Document scan preview"
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setShowZoom(false)}
            aria-label="Close zoom preview"
            className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={doc.thumbnailDataUrl}
            alt={`${doc.name} zoomed preview`}
            className="max-w-full max-h-[82dvh] rounded-xl object-contain bg-white"
            referrerPolicy="no-referrer"
          />
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                doc.thumbnailDataUrl!,
                doc.fileName || `${doc.name.toLowerCase().replace(/\s+/g, '-')}.jpg`
              )
            }
            className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-white text-[#111827] text-sm font-medium"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Scan</span>
          </button>
        </div>
      )}

      {/* Mark as Renewed Modal */}
      {showRenewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="renew-modal-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmRenew}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="renew-modal-title" className="text-base font-semibold text-[#111827]">
                  Mark as Renewed
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Updates the expiry date and resets your renewal checklist.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRenewModal(false)}
                aria-label="Close renew dialog"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F3F4F6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <input
              ref={renewFileRef}
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              onChange={(e) => void handleRenewScan(e.target.files?.[0])}
              className="sr-only"
            />

            <button
              type="button"
              disabled={isRenewScanning}
              onClick={() => renewFileRef.current?.click()}
              className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-[#D1D5DB] hover:border-[#1B4D3E]/50 text-xs font-medium text-[#1B4D3E] flex items-center justify-center gap-2 transition-colors"
            >
              {isRenewScanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Scanning renewed document...</span>
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Scan new expiry date instead</span>
                </>
              )}
            </button>

            <div>
              <label
                htmlFor="renew-expiry-date"
                className="block text-xs font-medium text-[#374151] mb-1.5"
              >
                New Expiry Date
              </label>
              <input
                id="renew-expiry-date"
                type="date"
                value={renewDate}
                onChange={(e) => setRenewDate(e.target.value)}
                required
                className="w-full h-11 px-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm text-[#111827] tabular-nums focus:outline-none focus:bg-white focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15"
              />
            </div>

            {renewError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {renewError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowRenewModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5E7EB] text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renewDate || isRenewScanning}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] text-sm font-semibold text-white transition-colors"
              >
                Update Expiry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
            <div>
              <h2 id="delete-modal-title" className="text-base font-semibold text-[#111827]">
                Delete document?
              </h2>
              <p className="text-sm text-[#6B7280] mt-1">
                "{doc.name}" and its saved checklist will be removed from this device.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5E7EB] text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  onDelete(doc.id);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
