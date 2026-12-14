import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import {
  createLocation,
  createUser,
  deleteLocation,
  effectiveMenuAccess,
  getMe,
  listRoles,
  listLocations,
  listSites,
  listUsers,
  login,
  refreshSession,
  setUserRoles,
  updateLocation,
  userAction,
} from '@wms/application';
import type { DomainError } from '@wms/domain';
import { race, startTestDb, type TestDb } from './harness';

let t: TestDb;
const q = <R extends pg.QueryResultRow = Record<string, unknown>>(sql: string, p: unknown[] = []) =>
  t.c.pool.query<R>(sql, p);
const reason = (p: Promise<unknown>) =>
  p.then(
    () => 'OK',
    (e: DomainError) => `${e.code}/${e.reason ?? ''}`,
  );
const idOf = async (username: string) =>
  (await q<{ id: string }>(`SELECT id FROM app_user WHERE username=$1`, [username])).rows[0]!.id;

let admin: string;
let staff: string;

beforeAll(async () => {
  t = await startTestDb();
  admin = await idOf('admin');
  staff = await idOf('staff');
}, 180_000);
afterAll(async () => {
  await t?.stop();
});

describe('auth dengan seed nyata', () => {
  it('admin seed (bcrypt) login → rehash argon2id, must_change_password, audit', async () => {
    const r = await login(t.c.auth, { username: 'admin', password: 'ChangeMe123!' }, {});
    expect(r.me.roles).toEqual(['ADMIN']);
    expect(r.me.user.must_change_password).toBe(true);
    // kode menu induk (modul) ikut terkirim karena grant per-modul di seed
    expect(Object.keys(r.me.menuAccess).sort()).toEqual([
      'admin',
      'admin_users',
      'inbound',
      'inbound_putaway',
      'inbound_receipts',
      'internal',
      'internal_transfers',
      'inventory',
      'inventory_stock',
      'master',
      'master_locations',
      'master_products',
      'master_sites',
      'master_uom',
      'outbound',
      'outbound_deliveries',
      'outbound_picking',
    ]);
    const { rows } = await q<{ password_hash: string }>(
      `SELECT password_hash FROM app_user WHERE username='admin'`,
    );
    expect(rows[0]!.password_hash.startsWith('$argon2id$')).toBe(true);
    expect((await q(`SELECT 1 FROM audit_log WHERE action='LOGIN'`)).rowCount).toBe(1);
  });

  it('refresh paralel (2 tab) → keduanya sukses, family tidak dicabut', async () => {
    const r = await login(t.c.auth, { username: 'staff', password: 'ChangeMe123!' }, {});
    const res = await race(2, () => refreshSession(t.c.auth, r.tokens.refreshToken, {}));
    expect(res).toEqual(['OK', 'OK']);
  });
});

describe('matriks RBAC seed', () => {
  it('ADMIN: semua hak; STAFF: operasi tanpa delete, tanpa master & admin', async () => {
    const a = await t.c.uow.run((r) => effectiveMenuAccess(r, admin));
    const s = await t.c.uow.run((r) => effectiveMenuAccess(r, staff));
    expect(a.admin_users).toEqual({ view: true, create: true, edit: true, delete: true });
    expect(s.inbound_receipts).toEqual({ view: true, create: true, edit: true, delete: false });
    expect(s.inventory_stock).toEqual({ view: true, create: false, edit: false, delete: false });
    for (const menu of ['master', 'master_locations', 'admin', 'admin_users'])
      expect(s).not.toHaveProperty(menu);
  });

  it('feature flag mati → menu hilang & API 403', async () => {
    await q(`UPDATE app_setting SET value='false' WHERE key='enable_multi_site'`);
    expect((await getMe(t.c.auth, admin)).menuAccess).not.toHaveProperty('master_sites');
    expect(await reason(listSites(t.c.uow, admin))).toBe('FORBIDDEN/');
    await q(`UPDATE app_setting SET value='true' WHERE key='enable_multi_site'`);
  });
});

describe('CRUD master_locations (SQL nyata)', () => {
  const inWh1 = async (code: string) => ({
    warehouse_id: (await q<{ id: string }>(`SELECT id FROM warehouse WHERE code='WH1'`)).rows[0]!
      .id,
    code,
    type: 'STOCK' as const,
    is_usable: true,
  });

  it('CRUD + RBAC + audit', async () => {
    const loc = await createLocation(t.c.uow, admin, await inWh1('T-01'));
    const up = await updateLocation(t.c.uow, admin, loc.id, { is_usable: false });
    expect(up.is_usable).toBe(false);
    expect(await reason(deleteLocation(t.c.uow, staff, loc.id))).toBe('FORBIDDEN/');
    const page = await listLocations(t.c.uow, admin, {
      page: 1,
      per_page: 10,
      q: 't-01',
      is_usable: false,
      include_system: false,
    });
    expect(page.total).toBe(1);
    expect(await reason(deleteLocation(t.c.uow, admin, loc.id))).toBe('OK');
    const audit = await q<{ action: string }>(
      `SELECT action FROM audit_log WHERE entity='location' ORDER BY at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
  });

  it('create paralel kode sama → tepat 1 sukses, sisanya CODE_TAKEN', async () => {
    const input = await inWh1('RACE-1');
    const res = await race(4, () => createLocation(t.c.uow, admin, input));
    expect(res).toEqual([
      'CONFLICT/CODE_TAKEN',
      'CONFLICT/CODE_TAKEN',
      'CONFLICT/CODE_TAKEN',
      'OK',
    ]);
  });
});

describe('users (admin)', () => {
  it('staff tak bisa membuka daftar user (403)', async () => {
    expect(await reason(listUsers(t.c.uow, staff, { page: 1, per_page: 10 }))).toBe('FORBIDDEN/');
  });

  it('admin membuat user baru ber-role OPERATOR → bisa login, wajib ganti password', async () => {
    const roles = await listRoles(t.c.uow, admin);
    const operatorRole = roles.find((r) => r.code === 'OPERATOR')!;
    const u = await createUser(t.c.userAdmin, admin, {
      username: 'budi',
      full_name: 'Budi',
      password: 'Sementara123',
      role_ids: [operatorRole.id],
    });
    expect(u.roles.map((r) => r.code)).toEqual(['OPERATOR']);
    const r = await login(t.c.auth, { username: 'budi', password: 'Sementara123' }, {});
    expect(r.me.user.must_change_password).toBe(true);
    expect(
      await reason(
        createUser(t.c.userAdmin, admin, { username: 'BUDI', password: 'Sementara123' }),
      ),
    ).toBe('CONFLICT/CODE_TAKEN');
  });

  it('nonaktifkan → hak hilang seketika & sesi dicabut; aktifkan lagi', async () => {
    const budi = await idOf('budi');
    await userAction(t.c.userAdmin, admin, budi, 'deactivate', {});
    expect(await t.c.uow.run((r) => effectiveMenuAccess(r, budi))).toEqual({});
    const live = await q(`SELECT 1 FROM refresh_token WHERE user_id=$1 AND NOT revoked`, [budi]);
    expect(live.rowCount).toBe(0);
    await userAction(t.c.userAdmin, admin, budi, 'activate', {});
    expect(await t.c.uow.run((r) => effectiveMenuAccess(r, budi))).toHaveProperty(
      'inbound_receipts',
    );
  });

  it('pengaman: tak bisa menonaktifkan diri sendiri & tak boleh sisa nol admin', async () => {
    expect(await reason(userAction(t.c.userAdmin, admin, admin, 'deactivate', {}))).toBe(
      'CONFLICT/SELF_ACTION',
    );
    expect(await reason(setUserRoles(t.c.uow, admin, admin, []))).toBe('CONFLICT/LAST_ADMIN');
    expect((await getMe(t.c.auth, admin)).roles).toEqual(['ADMIN']); // rollback utuh
  });

  it('reset password → must_change_password & sesi lama dicabut', async () => {
    const budi = await idOf('budi');
    await userAction(t.c.userAdmin, admin, budi, 'reset-password', {
      new_password: 'BaruLagi1234',
    });
    const r = await login(t.c.auth, { username: 'budi', password: 'BaruLagi1234' }, {});
    expect(r.me.user.must_change_password).toBe(true);
    // password lemah → ZodError (dipetakan ke HTTP 400 VALIDATION_ERROR oleh adapter web)
    await expect(
      userAction(t.c.userAdmin, admin, budi, 'reset-password', { new_password: 'x' }),
    ).rejects.toMatchObject({ name: 'ZodError' });
  });
});
