import { structuredLogger } from './logger';
import type { DomainEventRecord } from './types';

type EventCallback = (payload: Record<string, unknown>) => void;

class EventBus {
  private listeners: Map<string, EventCallback[]> = new Map();
  private recentEvents: DomainEventRecord[] = [];
  private totalPublished = 0;
  private totalDelivered = 0;
  private totalFailed = 0;

  subscribe(event: string, callback: EventCallback): () => void {
    const list = this.listeners.get(event) || [];
    list.push(callback);
    this.listeners.set(event, list);
    return () => {
      const current = this.listeners.get(event) || [];
      this.listeners.set(
        event,
        current.filter((cb) => cb !== callback)
      );
    };
  }

  publish(event: string, payload: Record<string, unknown> = {}): DomainEventRecord {
    this.totalPublished += 1;
    const list = this.listeners.get(event) || [];
    const wildcard = this.listeners.get('*') || [];
    const targets = [...list, ...wildcard];

    let deliveredCount = 0;
    let failedCount = 0;

    for (const cb of targets) {
      try {
        cb(payload);
        deliveredCount += 1;
        this.totalDelivered += 1;
      } catch (err) {
        failedCount += 1;
        this.totalFailed += 1;
        structuredLogger.error(`Error in event listener for ${event}`, err, { code: 'EVENT_DELIVERY_ERROR' });
      }
    }

    const record: DomainEventRecord = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      event,
      payloadKeys: Object.keys(payload),
      deliveredCount,
      failedCount,
      timestamp: new Date().toISOString(),
    };

    this.recentEvents.unshift(record);
    if (this.recentEvents.length > 100) {
      this.recentEvents.pop();
    }

    structuredLogger.info(`Event Published: ${event}`, {
      event,
      deliveredCount,
      failedCount,
      payloadSummary: record.payloadKeys,
    });

    return record;
  }

  getRecentEvents(limit = 50): DomainEventRecord[] {
    return this.recentEvents.slice(0, limit);
  }

  getDeliveryStats() {
    return {
      totalPublished: this.totalPublished,
      totalDelivered: this.totalDelivered,
      totalFailed: this.totalFailed,
      registeredEventTypes: Array.from(this.listeners.keys()),
    };
  }
}

export const eventBus = new EventBus();
