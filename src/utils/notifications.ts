import type { VaultDocument } from '../types';
import { getActiveAlertTrigger, getDaysRemaining, getExpiryInfo } from './dates';

export type BrowserNotifPermission = NotificationPermission | 'unsupported';

export function getNotificationPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function getActiveAlertsCount(docs: VaultDocument[], now: Date = new Date()): number {
  return docs.filter((doc) => {
    const days = getDaysRemaining(doc.expiryDate, now);
    return getActiveAlertTrigger(doc.reminders, days).active;
  }).length;
}

export function sendExpiryDigestNotification(
  docs: VaultDocument[],
  now: Date = new Date()
): boolean {
  if (getNotificationPermission() !== 'granted') return false;

  const active = docs
    .map((doc) => ({
      doc,
      info: getExpiryInfo(doc.expiryDate, now),
      trigger: getActiveAlertTrigger(doc.reminders, getDaysRemaining(doc.expiryDate, now)),
    }))
    .filter((entry) => entry.trigger.active)
    .sort((a, b) => a.info.daysRemaining - b.info.daysRemaining);

  try {
    if (active.length === 0) {
      new Notification('DocuTrack Vault reminders active', {
        body: 'All saved documents are currently outside their reminder windows.',
      });
    } else if (active.length === 1) {
      const top = active[0];
      new Notification(`Renewal Alert: ${top.doc.name}`, {
        body: `${top.info.label}. Open DocuTrack Vault to view the renewal checklist.`,
      });
    } else {
      const top = active[0];
      new Notification(`${active.length} documents need attention`, {
        body: `Nearest: ${top.doc.name} (${top.info.label}).`,
      });
    }
    return true;
  } catch {
    return false;
  }
}
