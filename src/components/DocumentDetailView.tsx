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
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { OWNER_PRESETS, type DocumentCategory, type VaultDocument } from '../types';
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
  const [editOwner, setEditOwner] = useState(doc.owner ?? '');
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
      owner: editOwner.trim().slice(0, 40) || undefined,
      expiryDate: editExpiry,
      issuerNote: editNote.trim() || undefined,
      isUnverifiedDraft: false,
      verifiedByUser: true,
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
      isUnverifiedDraft: false,
    });
    setShowRenewModal(false);
    setRenewDate('');
    setRenewThumbnail('');
    setRenewMime('');
    setRenewFileName('');
  };

  return (
    <div className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-4">
      {/* Top back bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 rounded-lg text-sm font-medium text-[#5A3E2B] hover:bg-[#EBD8BB] transition-colors"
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
              setEditOwner(doc.owner ?? '');
              setEditExpiry(doc.expiryDate);
              setEditNote(doc.issuerNote ?? '');
              setEditError('');
              setIsEditing((prev) => !prev);
            }}
            aria-label={isEditing ? 'Cancel editing' : 'Edit document'}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#EBD8BB]"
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
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#8F5610] hover:bg-[#FBF1E3]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Responsive 2-column desktop layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
      {/* Document Summary / Edit Form */}
      {isEditing ? (
        <form
          onSubmit={handleSaveEdit}
          className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3.5"
        >
          <h2 className="text-sm font-semibold text-[#5A3E2B]">Edit Document Details</h2>
          <div>
            <label htmlFor="edit-name" className="block text-xs font-medium text-[#5A3E2B] mb-1">
              Document Name
            </label>
            <input
              id="edit-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
            />
          </div>
          <div>
            <label htmlFor="edit-cat" className="block text-xs font-medium text-[#5A3E2B] mb-1">
              Category
            </label>
            <select
              id="edit-cat"
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value as DocumentCategory)}
              className="w-full h-11 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-owner" className="block text-xs font-medium text-[#5A3E2B] mb-1">
              Owner (optional)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {OWNER_PRESETS.map((preset) => {
                const selected = editOwner.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditOwner(selected ? '' : preset)}
                    className={`min-h-[28px] px-2.5 rounded-md text-xs font-medium border transition-colors ${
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
              id="edit-owner"
              type="text"
              maxLength={40}
              value={editOwner}
              onChange={(e) => setEditOwner(e.target.value)}
              placeholder="e.g., Self, Dad, Mom"
              className="w-full h-10 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
            />
          </div>
          <div>
            <label htmlFor="edit-date" className="block text-xs font-medium text-[#5A3E2B] mb-1">
              Expiry Date
            </label>
            <input
              id="edit-date"
              type="date"
              value={editExpiry}
              onChange={(e) => setEditExpiry(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] tabular-nums focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
            />
          </div>
          <div>
            <label htmlFor="edit-note" className="block text-xs font-medium text-[#5A3E2B] mb-1">
              Issuer or Note (optional)
            </label>
            <input
              id="edit-note"
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
            />
          </div>
          {editError && <p className="text-xs font-medium text-[#8F5610]">{editError}</p>}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="flex-1 min-h-[42px] rounded-xl border border-[#DFC7A4] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-xs font-semibold text-[#FAF6EE]"
            >
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border ${
                info.status === 'expired' || info.status === 'urgent'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  : info.status === 'soon'
                    ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
              }`}
            >
              <CategoryIcon category={doc.category} className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-semibold text-[#5A3E2B] leading-tight">
                {doc.name}
              </h1>
              <p className="text-xs text-[#765B48] mt-1 flex items-center gap-1.5 flex-wrap">
                <span>{doc.category}</span>
                {doc.owner?.trim() && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#DFC7A4] bg-[#F2E5D0]/85 px-1.5 py-0.5 text-[11px] font-medium text-[#5A3E2B] leading-4">
                    <User className="h-3 w-3 text-[#8F5610] shrink-0" aria-hidden="true" />
                    <span>{doc.owner.trim()}</span>
                  </span>
                )}
                {doc.issuerNote ? <span>· {doc.issuerNote}</span> : null}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#DFC7A4]">
            <div>
              <p className="text-[11px] font-medium text-[#765B48]">Valid until</p>
              <p className="text-base font-semibold text-[#5A3E2B] tabular-nums mt-0.5">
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
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
          >
            <CalendarCheck2 className="h-4 w-4 text-[#D5851F]" aria-hidden="true" />
            <span>Mark as Renewed</span>
          </button>
        </div>
      )}

      {/* Stored Digital Preview */}
      {doc.thumbnailDataUrl && (
        <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#5A3E2B]">Saved Scan</h2>
            <div className="flex items-center gap-1.5">
              {hasImagePreview && (
                <button
                  type="button"
                  onClick={() => setShowZoom(true)}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#DFC7A4] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-[#8F5610]" aria-hidden="true" />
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
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#DFC7A4] text-xs font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
              >
                <Download className="h-3.5 w-3.5 text-[#8F5610]" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          {hasImagePreview ? (
            <button
              type="button"
              onClick={() => setShowZoom(true)}
              aria-label="Open enlarged document scan"
              className="w-full rounded-xl overflow-hidden border border-[#DFC7A4] bg-[#F2E5D0]"
            >
              <img
                src={doc.thumbnailDataUrl}
                alt={`${doc.name} digital scan`}
                className="w-full max-h-56 object-contain mx-auto"
                referrerPolicy="no-referrer"
              />
            </button>
          ) : (
            <div className="rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] p-4 flex items-center gap-3">
              <FileText className="h-6 w-6 text-[#8F5610] shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#5A3E2B] truncate">
                  {doc.fileName || 'Document PDF'}
                </p>
                <p className="text-[11px] text-[#765B48]">PDF attachment saved locally</p>
              </div>
            </div>
          )}
        </section>
      )}
        </div>

        <div className="lg:col-span-7 space-y-4">
      {/* Reminder Toggles */}
      <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-2.5">
        <h2 className="text-sm font-semibold text-[#5A3E2B]">Reminders</h2>
        <div className="divide-y divide-[#F2E5D0]">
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
                <span className="text-sm text-[#5A3E2B]">{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={item.label}
                  onClick={() => handleToggleReminder(item.key)}
                  className={`relative inline-flex items-center h-6 w-11 p-0.5 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
                    active ? 'bg-[#D5851F]' : 'bg-[#D9CEC5]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-[#FAF6EE] shadow-sm transform transition-transform ${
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
      <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#5A3E2B]">Renewal Checklist</h2>
          <span className="text-xs font-medium text-[#765B48] tabular-nums">
            {completedCount}/{totalCount} done
          </span>
        </div>

        {/* Minimal progress bar */}
        <div className="h-1.5 w-full rounded-full bg-[#F2E5D0] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#D5851F] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ul className="space-y-1.5">
          {doc.checklist.map((item) => (
            <li key={item.id} className="flex items-start gap-2 group">
              <button
                type="button"
                onClick={() => handleToggleChecklist(item.id)}
                className="flex-1 flex items-start gap-2.5 text-left py-2 px-2 -mx-2 rounded-xl hover:bg-[#F2E5D0] transition-colors"
              >
                <span
                  className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    item.done
                      ? 'bg-[#5A3E2B] border-[#5A3E2B] text-[#D5851F]'
                      : 'bg-[#FAF6EE] border-[#DFC7A4]'
                  }`}
                >
                  {item.done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
                </span>
                <span
                  className={`text-sm leading-snug ${
                    item.done ? 'line-through text-[#765B48]/70' : 'text-[#5A3E2B]'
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
                  className="mt-1.5 h-8 w-8 rounded-lg flex items-center justify-center text-[#765B48] hover:text-[#8F5610] hover:bg-[#FBF1E3] shrink-0"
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
            className="flex-1 h-10 px-3 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F]"
          />
          <button
            type="submit"
            disabled={!newStepText.trim()}
            aria-label="Add step"
            className="h-10 w-10 rounded-xl bg-[#5A3E2B] disabled:bg-[#DFC7A4] disabled:text-[#3D2818] text-[#FAF6EE] flex items-center justify-center shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      {/* Official Indian Portals */}
      <section className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 space-y-2.5">
        <h2 className="text-sm font-semibold text-[#5A3E2B]">Official Portals</h2>
        <div className="space-y-2">
          {portals.map((portal) => (
            <a
              key={portal.url}
              href={portal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DFC7A4] hover:border-[#D5851F] hover:bg-[#F2E5D0] transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#5A3E2B]">{portal.label}</p>
                <p className="text-xs text-[#765B48] mt-0.5 truncate">{portal.description}</p>
              </div>
              <ExternalLink className="h-4 w-4 text-[#D5851F] shrink-0" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
        </div>
      </div>

      {/* Zoom Lightbox */}
      {showZoom && doc.thumbnailDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Document scan preview"
          className="fixed inset-0 z-50 bg-[#3D2818]/90 flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setShowZoom(false)}
            aria-label="Close zoom preview"
            className="absolute top-4 right-4 h-11 w-11 rounded-full bg-[#FAF6EE]/15 hover:bg-[#FAF6EE]/25 text-[#FAF6EE] flex items-center justify-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={doc.thumbnailDataUrl}
            alt={`${doc.name} zoomed preview`}
            className="max-w-full max-h-[82dvh] rounded-xl object-contain bg-[#FAF6EE]"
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
            className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#D5851F] text-[#3D2818] text-sm font-semibold"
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
          className="fixed inset-0 z-50 bg-[#3D2818]/50 flex items-end sm:items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmRenew}
            className="w-full max-w-md bg-[#FAF6EE] rounded-2xl border border-[#DFC7A4] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="renew-modal-title" className="text-base font-semibold text-[#5A3E2B]">
                  Mark as Renewed
                </h2>
                <p className="text-xs text-[#765B48] mt-0.5">
                  Updates the expiry date and resets your renewal checklist.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRenewModal(false)}
                aria-label="Close renew dialog"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[#765B48] hover:bg-[#F2E5D0]"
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
              className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-[#D5851F]/70 hover:border-[#5A3E2B] text-xs font-medium text-[#8F5610] flex items-center justify-center gap-2 transition-colors"
            >
              {isRenewScanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#D5851F]" aria-hidden="true" />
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
                className="block text-xs font-medium text-[#5A3E2B] mb-1.5"
              >
                New Expiry Date
              </label>
              <input
                id="renew-expiry-date"
                type="date"
                value={renewDate}
                onChange={(e) => setRenewDate(e.target.value)}
                required
                className="w-full h-11 px-3.5 rounded-xl bg-[#F2E5D0]/60 border border-[#DFC7A4] text-sm text-[#5A3E2B] tabular-nums focus:outline-none focus:bg-[#FAF6EE] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25"
              />
            </div>

            {renewError && (
              <p role="alert" className="text-xs font-medium text-[#8F5610]">
                {renewError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowRenewModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#DFC7A4] text-sm font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renewDate || isRenewScanning}
                className="flex-1 min-h-[44px] rounded-xl bg-[#5A3E2B] hover:bg-[#473021] disabled:bg-[#DFC7A4] disabled:text-[#3D2818] text-sm font-semibold text-[#FAF6EE] transition-colors"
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
          className="fixed inset-0 z-50 bg-[#3D2818]/50 flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#FAF6EE] rounded-2xl border border-[#E9C18A] p-5 space-y-4">
            <div>
              <h2 id="delete-modal-title" className="text-base font-semibold text-[#5A3E2B]">
                Delete document?
              </h2>
              <p className="text-sm text-[#765B48] mt-1">
                "{doc.name}" and its saved checklist will be removed from this device.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#DFC7A4] text-sm font-medium text-[#5A3E2B] hover:bg-[#F2E5D0]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  onDelete(doc.id);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#D5851F] hover:bg-[#8F5610] hover:text-[#FAF6EE] text-sm font-semibold text-[#3D2818] transition-colors"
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
