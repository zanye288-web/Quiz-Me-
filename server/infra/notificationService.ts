import { structuredLogger } from './logger';
import { eventBus } from './eventBus';
import type { NotificationMessage } from './types';

class NotificationService {
  private notifications: Map<string, NotificationMessage[]> = new Map();

  constructor() {
    // Wire event-driven operational & security notifications
    eventBus.subscribe('SUSPICIOUS_ACTIVITY_ALERT', (payload) => {
      const userId = String(payload.userId || 'system_admin');
      this.send(
        userId,
        'Suspicious Security Activity Detected',
        String(payload.reason || 'Unusual activity triggered a security alert on your account.'),
        'alert',
        'security'
      );
    });

    eventBus.subscribe('RELEASE_ROLLED_BACK', (payload) => {
      this.send(
        'system_admin',
        'Release Rollback Executed',
        `System rolled back to version ${String(payload.version || 'previous')}.`,
        'warning',
        'system'
      );
    });

    eventBus.subscribe('JOB_FAILED_PERMANENTLY', (payload) => {
      this.send(
        'system_admin',
        'Background Job Failed',
        `Job "${String(payload.name || 'unknown')}" exhausted retries.`,
        'alert',
        'system'
      );
    });
  }

  send(
    userId: string,
    title: string,
    message: string,
    type: NotificationMessage['type'] = 'info',
    channel: NotificationMessage['channel'] = 'in_app'
  ): NotificationMessage {
    const id = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const notif: NotificationMessage = {
      id,
      userId,
      title,
      message,
      type,
      channel,
      read: false,
      createdAt: new Date().toISOString(),
    };

    const userNotifs = this.notifications.get(userId) || [];
    userNotifs.unshift(notif);
    if (userNotifs.length > 200) userNotifs.pop();
    this.notifications.set(userId, userNotifs);

    structuredLogger.info(`Notification dispatched`, { userId, title, type, channel });
    return notif;
  }

  getUserNotifications(userId: string): NotificationMessage[] {
    return this.notifications.get(userId) || [];
  }

  markAsRead(userId: string, notificationId: string): boolean {
    const userNotifs = this.notifications.get(userId) || [];
    const notif = userNotifs.find((n) => n.id === notificationId);
    if (notif) {
      notif.read = true;
      return true;
    }
    return false;
  }

  pruneOlderThanDays(days: number): number {
    const cutoffMs = Date.now() - days * 86_400_000;
    let removed = 0;
    for (const [uid, list] of this.notifications.entries()) {
      const kept = list.filter((n) => new Date(n.createdAt).getTime() >= cutoffMs);
      removed += list.length - kept.length;
      this.notifications.set(uid, kept);
    }
    return removed;
  }
}

export const notificationService = new NotificationService();
