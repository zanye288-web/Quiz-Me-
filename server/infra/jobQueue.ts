import { structuredLogger } from './logger';
import { eventBus } from './eventBus';
import { dbReliability } from './dbReliability';
import { notificationService } from './notificationService';
import type { BackgroundJob } from './types';

type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

class BackgroundJobQueue {
  private jobs: Map<string, BackgroundJob> = new Map();
  private handlers: Map<string, JobHandler> = new Map();
  private processingPromise: Promise<void> | null = null;

  registerHandler(name: string, handler: JobHandler) {
    this.handlers.set(name, handler);
  }

  enqueue(name: string, payload: Record<string, unknown> = {}, idempotencyKey?: string): BackgroundJob {
    if (idempotencyKey) {
      for (const job of this.jobs.values()) {
        if (
          job.idempotencyKey === idempotencyKey &&
          (job.status === 'pending' || job.status === 'running' || job.status === 'completed')
        ) {
          structuredLogger.info(`Duplicate background job prevented by idempotency key: ${idempotencyKey}`);
          return job;
        }
      }
    }

    const now = new Date().toISOString();
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const job: BackgroundJob = {
      id,
      name,
      payload,
      status: 'pending',
      attempts: 0,
      maxAttempts: 3,
      idempotencyKey,
      runAt: now,
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.set(id, job);
    structuredLogger.info(`Background job enqueued: ${name} (${id})`, { idempotencyKey });
    void this.processQueue();
    return job;
  }

  getJobs(): BackgroundJob[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  retryJob(jobId: string): BackgroundJob | null {
    const job = this.jobs.get(jobId);
    if (!job || job.status === 'running') return null;
    job.status = 'pending';
    job.attempts = 0;
    job.error = undefined;
    job.updatedAt = new Date().toISOString();
    void this.processQueue();
    return job;
  }

  cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.status === 'completed' || job.status === 'running') return false;
    job.status = 'cancelled';
    job.updatedAt = new Date().toISOString();
    return true;
  }

  async processQueue(): Promise<void> {
    if (this.processingPromise) {
      return this.processingPromise;
    }

    this.processingPromise = (async () => {
      try {
        let hasMorePending = true;
        while (hasMorePending) {
          hasMorePending = false;
          for (const job of this.jobs.values()) {
            if (job.status === 'pending' && job.attempts < job.maxAttempts) {
              hasMorePending = true;
              job.status = 'running';
              job.attempts += 1;
              job.updatedAt = new Date().toISOString();

              const handler = this.handlers.get(job.name);
              if (!handler) {
                job.status = 'failed';
                job.error = `No handler registered for job type: ${job.name}`;
                job.updatedAt = new Date().toISOString();
                structuredLogger.error(job.error, undefined, { code: 'JOB_HANDLER_MISSING' });
                eventBus.publish('JOB_FAILED_PERMANENTLY', { jobId: job.id, name: job.name });
                continue;
              }

              try {
                await handler(job.payload);
                job.status = 'completed';
                job.updatedAt = new Date().toISOString();
                structuredLogger.info(`Background job completed: ${job.name} (${job.id})`);
                eventBus.publish('JOB_COMPLETED', { jobId: job.id, name: job.name });
              } catch (err: unknown) {
                job.error = err instanceof Error ? err.message : String(err);
                job.updatedAt = new Date().toISOString();
                if (job.attempts >= job.maxAttempts) {
                  job.status = 'failed';
                  structuredLogger.error(
                    `Background job permanently failed after ${job.attempts} attempts: ${job.name}`,
                    err,
                    { code: 'JOB_EXECUTION_FAILED' }
                  );
                  eventBus.publish('JOB_FAILED_PERMANENTLY', { jobId: job.id, name: job.name, error: job.error });
                } else {
                  job.status = 'pending';
                  structuredLogger.warn(`Background job failed attempt ${job.attempts}/${job.maxAttempts}, retrying: ${job.name}`);
                }
              }
            }
          }
        }
      } finally {
        this.processingPromise = null;
      }
    })();

    return this.processingPromise;
  }
}

export const jobQueue = new BackgroundJobQueue();

// Register real operational job handlers
jobQueue.registerHandler('send_notification', async (payload) => {
  notificationService.send(
    String(payload.userId || 'system_admin'),
    String(payload.title || 'System Notification'),
    String(payload.message || ''),
    (payload.type as 'info' | 'success' | 'warning' | 'alert') || 'info',
    'system'
  );
});

jobQueue.registerHandler('database_maintenance', async () => {
  await dbReliability.runMaintenanceTasks();
});

jobQueue.registerHandler('backup_snapshot', async (payload) => {
  dbReliability.createBackup(
    (payload.data as Record<string, unknown>) || {},
    String(payload.actorId || 'system_scheduler')
  );
});

jobQueue.registerHandler('retention_purge', async (payload) => {
  dbReliability.enforceRetentionPolicies(String(payload.actorId || 'system_scheduler'));
});

jobQueue.registerHandler('integrity_audit', async () => {
  const report = await dbReliability.validateDataIntegrity();
  if (!report.passed) {
    throw new Error('Integrity audit reported one or more failing checks.');
  }
});
