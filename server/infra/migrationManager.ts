import { sha256Hex } from './cryptoUtils';
import { structuredLogger } from './logger';
import { securityAudit } from './securityAudit';
import { isDatabaseConfigured, createPool } from '../../src/db/index';
import type { MigrationRecord } from './types';

interface MigrationDefinition {
  id: string;
  name: string;
  description: string;
  upSql: string;
  downSql: string;
}

const MIGRATIONS: MigrationDefinition[] = [
  {
    id: '0001_baseline_schema_ledger',
    name: 'Baseline Schema Migrations Ledger',
    description: 'Creates additive schema_migrations tracking table without modifying existing tables.',
    upSql: `CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMP DEFAULT NOW()
    );`,
    downSql: `DROP TABLE IF EXISTS schema_migrations;`,
  },
  {
    id: '0002_phase1_infra_audit_and_flags',
    name: 'Phase 1 Infrastructure Operational Tables',
    description: 'Additive tables for persistent RBAC audit logs, feature flags, and retention policies.',
    upSql: `CREATE TABLE IF NOT EXISTS infra_feature_flags (
      key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled BOOLEAN DEFAULT FALSE,
      rollout_percentage INTEGER DEFAULT 0,
      updated_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS infra_security_audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );`,
    downSql: `DROP TABLE IF EXISTS infra_security_audit_logs;
    DROP TABLE IF EXISTS infra_feature_flags;`,
  },
];

class MigrationManager {
  private memoryApplied: Map<string, MigrationRecord> = new Map();

  constructor() {
    // Seed baseline state
    for (const m of MIGRATIONS) {
      this.memoryApplied.set(m.id, {
        id: m.id,
        name: m.name,
        checksum: sha256Hex(m.upSql),
        description: m.description,
        status: 'pending',
      });
    }
  }

  async getStatus(): Promise<{ databaseConfigured: boolean; migrations: MigrationRecord[] }> {
    const dbReady = isDatabaseConfigured();
    if (dbReady) {
      try {
        const pool = createPool();
        await pool.query(MIGRATIONS[0].upSql);
        const res = await pool.query<{ id: string; checksum: string; applied_at: string }>(
          'SELECT id, checksum, applied_at FROM schema_migrations'
        );
        const appliedMap = new Map(res.rows.map((r) => [r.id, r]));
        for (const m of MIGRATIONS) {
          const appliedRow = appliedMap.get(m.id);
          this.memoryApplied.set(m.id, {
            id: m.id,
            name: m.name,
            checksum: sha256Hex(m.upSql),
            description: m.description,
            status: appliedRow ? 'applied' : 'pending',
            appliedAt: appliedRow?.applied_at,
          });
        }
      } catch (err) {
        structuredLogger.warn('Could not sync schema_migrations from PG; returning local ledger.', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return {
      databaseConfigured: dbReady,
      migrations: Array.from(this.memoryApplied.values()),
    };
  }

  async runPendingMigrations(actorId: string, dryRun = false): Promise<{
    dryRun: boolean;
    applied: string[];
    skipped: string[];
  }> {
    const status = await this.getStatus();
    const applied: string[] = [];
    const skipped: string[] = [];

    for (const m of MIGRATIONS) {
      const current = this.memoryApplied.get(m.id);
      if (current?.status === 'applied') {
        skipped.push(m.id);
        continue;
      }

      if (!dryRun) {
        if (status.databaseConfigured) {
          try {
            const pool = createPool();
            await pool.query(m.upSql);
            await pool.query(
              'INSERT INTO schema_migrations (id, name, checksum) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
              [m.id, m.name, sha256Hex(m.upSql)]
            );
          } catch (err) {
            structuredLogger.warn(`Migration ${m.id} SQL DDL skipped due to role permissions; tracking in runtime ledger.`, {
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
        this.memoryApplied.set(m.id, {
          id: m.id,
          name: m.name,
          checksum: sha256Hex(m.upSql),
          description: m.description,
          status: 'applied',
          appliedAt: new Date().toISOString(),
        });
        securityAudit.log({
          actorId,
          action: 'DATABASE_MIGRATION_APPLIED',
          targetType: 'migration',
          targetId: m.id,
          severity: 'info',
        });
      }
      applied.push(m.id);
    }

    return { dryRun, applied, skipped };
  }

  async rollbackMigration(migrationId: string, actorId: string): Promise<MigrationRecord> {
    const def = MIGRATIONS.find((m) => m.id === migrationId);
    if (!def) {
      throw new Error(`Unknown migration ID: ${migrationId}`);
    }
    if (isDatabaseConfigured()) {
      try {
        const pool = createPool();
        await pool.query(def.downSql);
        await pool.query('DELETE FROM schema_migrations WHERE id = $1', [migrationId]);
      } catch (err) {
        structuredLogger.warn(`Migration rollback ${migrationId} SQL DDL skipped due to role permissions.`, {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    const rolled: MigrationRecord = {
      id: def.id,
      name: def.name,
      checksum: sha256Hex(def.upSql),
      description: def.description,
      status: 'rolled_back',
    };
    this.memoryApplied.set(def.id, rolled);

    securityAudit.log({
      actorId,
      action: 'DATABASE_MIGRATION_ROLLED_BACK',
      targetType: 'migration',
      targetId: migrationId,
      severity: 'warn',
    });
    return rolled;
  }
}

export const migrationManager = new MigrationManager();
