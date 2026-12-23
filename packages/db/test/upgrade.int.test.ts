import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { currentSchemaVersion, MIGRATIONS_DIR, runMigrations, runSeed } from '../src';
import { startPostgres } from './pg';

/**
 * Uji UPGRADE (forward-only, migration §2.1): instalasi yang sudah berjalan di versi lama
 * (hanya migrasi 0001 terpasang) harus bisa naik ke versi terbaru dengan `migrate` + `seed` biasa —
 * persis yang dijalankan container `migrate` saat deploy ulang.
 *
 * Tiap migrasi diuji bertahap: DB dibuat dengan journal dipotong sampai migrasi ke-k, lalu
 * upgrade penuh. Menangkap kesalahan seperti mengedit migrasi lama (drizzle melewatinya diam-diam).
 */
const journal = JSON.parse(
  readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf8'),
) as {
  entries: { tag: string }[];
};

/** Salinan folder migrasi dengan journal hanya berisi `k` migrasi pertama. */
function migrationsUpTo(k: number) {
  const dir = mkdtempSync(path.join(tmpdir(), 'wms-mig-'));
  cpSync(MIGRATIONS_DIR, dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'meta/_journal.json'),
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, k) }),
  );
  return dir;
}

describe('upgrade dari versi lama ke terbaru', () => {
  let container: StartedPostgreSqlContainer;
  let url: string;

  beforeAll(async () => {
    container = await startPostgres();
    url = container.getConnectionUri();
  }, 120_000);
  afterAll(async () => {
    await container?.stop();
  });

  it.each(journal.entries.slice(0, -1).map((e, i) => [e.tag, i + 1]))(
    'dari %s → terbaru: semua migrasi baru terpasang & seed sukses',
    async (_tag, k) => {
      const db = `up_${k}`;
      const admin = new pg.Pool({ connectionString: url, max: 1 });
      await admin.query(`CREATE DATABASE ${db}`);
      await admin.end();
      const pool = new pg.Pool({ connectionString: url.replace(/\/[^/]+$/, `/${db}`), max: 2 });
      const old = migrationsUpTo(k);
      try {
        await migrate(drizzle(pool), { migrationsFolder: old }); // keadaan server lama
        // Menu contoh dari seed versi lama — harus hilang oleh migrasi 0007
        await pool.query(`INSERT INTO menu (code, name) VALUES ('sample', 'Sample')`);
        await pool.query(
          `INSERT INTO menu (code, name, route, parent_id)
           SELECT 'sample_items', 'Sample Items', '/sample/items', id FROM menu WHERE code = 'sample'`,
        );
        await runMigrations(pool); // deploy ulang: migrate …
        await runSeed(pool); // … lalu seed
        await runSeed(pool);
        const last = journal.entries.at(-1)!.tag.slice(0, 4);
        expect(await currentSchemaVersion(pool)).toBe(last);
        const applied = await pool.query(`SELECT version FROM schema_migration ORDER BY version`);
        expect(applied.rows.map((r) => r.version)).toEqual(
          journal.entries.map((e) => e.tag.slice(0, 4)),
        );
        const sample = await pool.query(`SELECT 1 FROM menu WHERE code LIKE 'sample%'`);
        expect(sample.rowCount).toBe(0);
      } finally {
        rmSync(old, { recursive: true, force: true });
        await pool.end();
      }
    },
  );
});
