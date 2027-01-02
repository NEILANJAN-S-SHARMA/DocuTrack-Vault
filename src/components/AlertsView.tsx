import { Bell, BellOff, ChevronRight, CheckCircle2, Send } from 'lucide-react';
import type { VaultDocument } from '../types';
import {
  formatReadableDate,
  getActiveAlertTrigger,
  getDaysRemaining,
  getExpiryInfo,
} from '../utils/dates';
import type { BrowserNotifPermission } from '../utils/notifications';
import { StatusBadge } from './StatusBadge';

interface AlertsViewProps {
  documents: VaultDocument[];
  notifPermission: BrowserNotifPermission;
  onEnableNotifications: () => Promise<void>;
  onSendTestNotification: () => void;
  onSelectDocument: (id: string) => void;
}

export function AlertsView({
  documents,
  notifPermission,
  onEnableNotifications,
  onSendTestNotification,
  onSelectDocument,
}: AlertsViewProps) {
  const alertEntries = documents
    .map((doc) => {
      const days = getDaysRemaining(doc.expiryDate);
      const trigger = getActiveAlertTrigger(doc.reminders, days);
      const info = getExpiryInfo(doc.expiryDate);
      return { doc, trigger, info };
    })
    .filter((entry) => entry.trigger.active)
    .sort((a, b) => a.info.daysRemaining - b.info.daysRemaining);

  const urgentEntries = alertEntries.filter(
    (e) => e.info.status === 'expired' || e.info.status === 'urgent'
  );
  const upcomingEntries = alertEntries.filter((e) => e.info.status === 'soon');

  return (
    <div className="px-4 md:px-0 pt-3 md:pt-0 pb-8 space-y-5">
      <div className="md:hidden">
        <h2 className="text-lg font-semibold text-[#5A3E2B] tracking-tight">Alerts</h2>
        <p className="text-xs text-[#765B48] mt-0.5">
          Live renewals based on each document's active reminder windows
        </p>
      </div>

      {/* Browser Notification API card */}
      <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-5">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#FBF1E3] border border-[#E9C18A] text-[#D5851F] flex items-center justify-center shrink-0">
            {notifPermission === 'denied' || notifPermission === 'unsupported' ? (
              <BellOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Bell className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[#5A3E2B]">Browser Reminders</h3>
            <p className="text-xs text-[#765B48] mt-0.5 leading-relaxed">
              {notifPermission === 'granted'
                ? 'Reminders are enabled on this browser.'
                : notifPermission === 'denied'
                  ? 'Notifications are blocked in browser settings. In-app alerts still stay live below.'
                  : notifPermission === 'unsupported'
                    ? 'This browser does not support desktop/mobile push notifications. In-app alerts remain active.'
                    : 'Allow browser notifications for upcoming 30-day and 7-day expiry reminders.'}
            </p>
          </div>
        </div>

        {notifPermission === 'default' && (
          <button
            type="button"
            onClick={() => void onEnableNotifications()}
            className="w-full md:w-auto shrink-0 min-h-[42px] px-5 rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
          >
            Enable Reminders
          </button>
        )}

        {notifPermission === 'granted' && (
          <button
            type="button"
            onClick={onSendTestNotification}
            className="w-full md:w-auto shrink-0 min-h-[40px] px-4 rounded-xl border border-[#DFC7A4] bg-[#F2E5D0] hover:bg-[#EBD8BB] text-xs font-medium text-[#5A3E2B] flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Send className="h-3.5 w-3.5 text-[#D5851F]" aria-hidden="true" />
            <span>Send current expiry alert</span>
          </button>
        )}
      </div>

      {/* Live Alerts Feed */}
      {alertEntries.length === 0 ? (
        <div className="bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl px-6 py-10 text-center">
          <div className="mx-auto h-11 w-11 rounded-2xl bg-[#FBF1E3] border border-[#E9C18A] text-[#8F5610] flex items-center justify-center mb-3">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-[#5A3E2B]">All caught up</h3>
          <p className="text-xs text-[#765B48] mt-1 leading-relaxed">
            No documents are currently expired or inside an active reminder window.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {urgentEntries.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#991B1B] px-0.5">
                Expired & Urgent ({urgentEntries.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-4">
                {urgentEntries.map(({ doc, info, trigger }) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocument(doc.id)}
                    className="w-full text-left bg-[#FAF6EE] border border-[#DFC7A4] hover:border-[#B91C1C] rounded-2xl p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#5A3E2B] truncate">
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#765B48] mt-0.5">
                          {trigger.reason} · {formatReadableDate(doc.expiryDate)}
                          {doc.owner?.trim() ? ` · ${doc.owner.trim()}` : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#DFC7A4] shrink-0 mt-1" aria-hidden="true" />
                    </div>
                    <div className="mt-2.5">
                      <StatusBadge status={info.status} label={info.label} compact />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {upcomingEntries.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#B45309] px-0.5">
                Upcoming within 30 Days ({upcomingEntries.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-4">
                {upcomingEntries.map(({ doc, info, trigger }) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocument(doc.id)}
                    className="w-full text-left bg-[#FAF6EE] border border-[#E9C18A] hover:border-[#D97706] rounded-2xl p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#5A3E2B] truncate">
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#765B48] mt-0.5">
                          {trigger.reason} · {formatReadableDate(doc.expiryDate)}
                          {doc.owner?.trim() ? ` · ${doc.owner.trim()}` : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#D5851F] shrink-0 mt-1" aria-hidden="true" />
                    </div>
                    <div className="mt-2.5">
                      <StatusBadge status={info.status} label={info.label} compact />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
