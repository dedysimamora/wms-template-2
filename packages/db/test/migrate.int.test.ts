import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { currentSchemaVersion, isSchemaInRange, runMigrations, runSeed } from '../src';
import { startPostgres } from './pg';

/** Uji integrasi: semua migrasi dari nol + seed 2× pada PG 14 (versi minimum target). */
describe('migrasi dari nol di PostgreSQL 14', () => {
  let container: StartedPostgreSqlContainer;
  let pool: pg.Pool;

  beforeAll(async () => {
    container = await startPostgres();
    pool = new pg.Pool({ connectionString: container.getConnectionUri(), max: 2 });
  }, 120_000);
  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  it('migrate idempoten + schema_migration tercatat', async () => {
    await runMigrations(pool);
    await runMigrations(pool);
    const v = await currentSchemaVersion(pool);
    expect(v).toBe('0007');
    expect(isSchemaInRange(v, '0001', '0007')).toBe(true);
    expect(isSchemaInRange(v, '0001', '0001')).toBe(false); // app lama menolak schema lebih baru
    expect(isSchemaInRange(v, '0008', '0009')).toBe(false);
  });

  it('seed idempoten: 2 user, 6 role, 17 menu, 4 kategori, 8 uom', async () => {
    await runSeed(pool);
    await runSeed(pool);
    const n = async (t: string) =>
      (await pool.query<{ n: number }>(`SELECT count(*)::int n FROM ${t}`)).rows[0]!.n;
    expect(await n('app_user')).toBe(2);
    expect(await n('role')).toBe(6);
    expect(await n('menu')).toBe(17);
    expect(await n('uom_category')).toBe(4);
    expect(await n('uom')).toBe(8);
  });

  it('audit_log append-only (trigger)', async () => {
    await pool.query(`INSERT INTO audit_log(entity, action) VALUES ('test', 'X')`);
    await expect(pool.query(`UPDATE audit_log SET action = 'Y'`)).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM audit_log`)).rejects.toThrow(/append-only/);
  });
});
