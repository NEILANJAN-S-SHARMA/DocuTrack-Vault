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
    <div className="px-4 pt-3 pb-8 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#111827] tracking-tight">Alerts</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Live renewals based on each document's active reminder windows
        </p>
      </div>

      {/* Browser Notification API card */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#1B4D3E]/[0.08] text-[#1B4D3E] flex items-center justify-center shrink-0">
            {notifPermission === 'denied' || notifPermission === 'unsupported' ? (
              <BellOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Bell className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[#111827]">Browser Reminders</h3>
            <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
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
            className="w-full min-h-[42px] px-4 rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-white text-xs font-semibold transition-colors"
          >
            Enable Reminders
          </button>
        )}

        {notifPermission === 'granted' && (
          <button
            type="button"
            onClick={onSendTestNotification}
            className="w-full min-h-[40px] px-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-xs font-medium text-[#111827] flex items-center justify-center gap-1.5 transition-colors"
          >
            <Send className="h-3.5 w-3.5 text-[#1B4D3E]" aria-hidden="true" />
            <span>Send current expiry alert</span>
          </button>
        )}
      </div>

      {/* Live Alerts Feed */}
      {alertEntries.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl px-6 py-10 text-center">
          <div className="mx-auto h-11 w-11 rounded-2xl bg-emerald-50 text-[#1B4D3E] flex items-center justify-center mb-3">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-[#111827]">All caught up</h3>
          <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
            No documents are currently expired or inside an active reminder window.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {urgentEntries.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#374151] px-0.5">
                Expired & Urgent ({urgentEntries.length})
              </h3>
              <div className="space-y-2.5">
                {urgentEntries.map(({ doc, info, trigger }) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocument(doc.id)}
                    className="w-full text-left bg-white border border-[#E5E7EB] hover:border-red-300 rounded-2xl p-3.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#111827] truncate">
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {trigger.reason} · {formatReadableDate(doc.expiryDate)}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#9CA3AF] shrink-0 mt-1" aria-hidden="true" />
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
              <h3 className="text-xs font-semibold text-[#374151] px-0.5">
                Upcoming within 30 Days ({upcomingEntries.length})
              </h3>
              <div className="space-y-2.5">
                {upcomingEntries.map(({ doc, info, trigger }) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocument(doc.id)}
                    className="w-full text-left bg-white border border-[#E5E7EB] hover:border-amber-300 rounded-2xl p-3.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#111827] truncate">
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {trigger.reason} · {formatReadableDate(doc.expiryDate)}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#9CA3AF] shrink-0 mt-1" aria-hidden="true" />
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
