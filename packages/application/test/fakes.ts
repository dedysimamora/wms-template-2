import type {
  AuditEntry,
  Clock,
  FileStorage,
  PasswordHasher,
  RefreshTokenRecord,
  Repos,
  TokenService,
  UnitOfWork,
  UserRecord,
} from '../src';
import type {
  DeliveryDto,
  DeliveryQueueDto,
  LocationDto,
  ProductDto,
  ReceiptDto,
  PutawayReceiptDto,
  SiteDto,
  TransferDto,
  UomCategoryDto,
  UomDto,
  WarehouseDto,
} from '@wms/contracts';
import { formatUomQty, type MenuAccessFlags, toOdooTypeRatio } from '@wms/domain';

/**
 * Repository palsu (in-memory) untuk unit test use-case — cepat, tanpa DB.
 * Perilaku SQL sungguhan (lock, constraint) diuji di packages/infrastructure/test (Testcontainers).
 */
export class FakeClock implements Clock {
  constructor(public t = new Date('2026-11-01T08:00:00Z')) {}
  now() {
    return new Date(this.t);
  }
  advance(ms: number) {
    this.t = new Date(this.t.getTime() + ms);
  }
}

export const hasher: PasswordHasher = {
  hash: async (p) => `argon:${p}`,
  verify: async (h, p) => ({
    ok: h === `argon:${p}` || h === `bcrypt:${p}`,
    needsRehash: h.startsWith('bcrypt:'),
  }),
  dummyVerify: async () => {},
};

let n = 0;
export const tokens: TokenService = {
  signAccess: async (c) => ({
    token: `access-${c.sub}-${++n}`,
    expiresAt: new Date(Date.now() + 900_000),
  }),
  verifyAccess: async () => null,
  newRefreshToken: () => {
    const raw = `rt-${++n}`;
    return { raw, hash: `h(${raw})` };
  },
  hashRefresh: (raw) => `h(${raw})`,
};

const flags = (v: boolean, c: boolean, e: boolean, d: boolean): MenuAccessFlags => ({
  view: v,
  create: c,
  edit: e,
  delete: d,
});

export type World = {
  users: UserRecord[];
  roles: Record<string, string[]>;
  access: Record<string, Array<{ menuCode: string } & MenuAccessFlags>>;
  settings: Record<string, { value: string | null; dataType: string }>;
  refresh: Array<RefreshTokenRecord & { hash: string }>;
  audit: AuditEntry[];
  products: ProductDto[];
  uomCategories: UomCategoryDto[];
  uoms: UomDto[];
  sites: SiteDto[];
  warehouses: WarehouseDto[];
  locations: LocationDto[];
  receipts: ReceiptDto[];
  deliveries: DeliveryDto[];
  transfers: TransferDto[];
  partners: Array<{ id: string; code: string; name: string }>;
  docSeq: Record<string, number>;
  hus: Array<{
    id: string;
    code: string;
    status: string;
    productId: string | null;
    locationId: string | null;
  }>;
  quants: Array<{
    productId: string;
    locationId: string;
    huId: string | null;
    qty: string;
  }>;
  /** Ledger: yang perlu diperiksa tes saja. */
  moves: Array<{
    huId: string | null;
    fromLocationId: string;
    toLocationId: string;
    qty: string;
    uomId: string;
  }>;
  operationTypeRcv: { id: string; code: string; name: string; default_src_location_id: string };
  operationTypeOut: {
    id: string;
    code: string;
    name: string;
    default_dest_location_id: string;
  };
  operationTypeTrf: { id: string; code: string; name: string };
  /** key → isi file yang "tersimpan" di FakeStorage. */
  files: Map<string, Uint8Array>;
};

const user = (id: string, username: string, passwordHash: string, mcp: boolean): UserRecord => ({
  id,
  username,
  fullName: username,
  passwordHash,
  status: 'ACTIVE',
  mustChangePassword: mcp,
  failedLoginCount: 0,
  lockedUntil: null,
});

/** Dunia awal = cermin seed: admin (ADMIN), staff (STAFF, operasi tanpa hapus & tanpa master), auditor (lihat master). */
export function world(): World {
  return {
    users: [
      user('u1', 'admin', 'bcrypt:ChangeMe123!', true),
      user('u2', 'staff', 'argon:Secret12345', false),
      user('u3', 'auditor', 'argon:Secret12345', false),
    ],
    roles: { u1: ['ADMIN'], u2: ['STAFF'], u3: ['AUDITOR'] },
    access: {
      u1: [
        { menuCode: 'admin_users', ...flags(true, true, true, true) },
        { menuCode: 'master_products', ...flags(true, true, true, true) },
        { menuCode: 'master_uom', ...flags(true, true, true, true) },
        { menuCode: 'master_sites', ...flags(true, true, true, true) },
        { menuCode: 'master_locations', ...flags(true, true, true, true) },
        { menuCode: 'inbound_receipts', ...flags(true, true, true, true) },
        { menuCode: 'inbound_putaway', ...flags(true, true, true, true) },
        { menuCode: 'outbound_picking', ...flags(true, true, true, true) },
        { menuCode: 'outbound_deliveries', ...flags(true, true, true, true) },
        { menuCode: 'internal_transfers', ...flags(true, true, true, true) },
        { menuCode: 'inventory_stock', ...flags(true, true, true, true) },
      ],
      u2: [
        { menuCode: 'inbound_receipts', ...flags(true, true, true, false) },
        { menuCode: 'inbound_putaway', ...flags(true, true, true, false) },
        { menuCode: 'outbound_picking', ...flags(true, true, true, false) },
        { menuCode: 'outbound_deliveries', ...flags(true, true, true, false) },
        { menuCode: 'internal_transfers', ...flags(true, true, true, false) },
        { menuCode: 'inventory_stock', ...flags(true, false, false, false) },
      ],
      u3: [
        { menuCode: 'master_products', ...flags(true, false, false, false) },
        { menuCode: 'master_uom', ...flags(true, false, false, false) },
        { menuCode: 'master_sites', ...flags(true, false, false, false) },
        { menuCode: 'master_locations', ...flags(true, false, false, false) },
        { menuCode: 'inventory_stock', ...flags(true, false, false, false) },
      ],
    },
    settings: {
      login_max_failed_attempts: { value: '3', dataType: 'integer' },
      lockout_minutes: { value: '15', dataType: 'integer' },
      enable_multi_site: { value: 'true', dataType: 'boolean' },
    },
    refresh: [],
    audit: [],
    products: [],
    uomCategories: [
      {
        id: 'cat-unit',
        code: 'UNIT',
        name: 'Unit',
        uom_count: 1,
        uoms: [
          {
            id: 'uom-pcs',
            code: 'PCS',
            name: 'Pieces',
            is_reference: true,
            is_active: true,
          },
        ],
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'cat-weight',
        code: 'WEIGHT',
        name: 'Weight',
        uom_count: 1,
        uoms: [
          {
            id: 'uom-kg',
            code: 'KG',
            name: 'Kilogram',
            is_reference: true,
            is_active: true,
          },
        ],
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    uoms: [
      {
        id: 'uom-pcs',
        code: 'PCS',
        name: 'Pieces',
        category: { id: 'cat-unit', code: 'UNIT', name: 'Unit' },
        ratio_to_ref: '1',
        is_reference: true,
        uom_type: 'reference',
        ratio: '1',
        is_active: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'uom-kg',
        code: 'KG',
        name: 'Kilogram',
        category: { id: 'cat-weight', code: 'WEIGHT', name: 'Weight' },
        ratio_to_ref: '1',
        is_reference: true,
        uom_type: 'reference',
        ratio: '1',
        is_active: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    sites: [
      {
        id: 'site-main',
        code: 'MAIN',
        name: 'Main Site',
        address: 'Default plant',
        warehouses: [],
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    warehouses: [
      {
        id: 'wh-1',
        site_id: 'site-main',
        code: 'WH1',
        name: 'Main Warehouse',
        timezone: 'Asia/Jakarta',
        location_count: 1,
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    locations: [
      {
        id: 'loc-sys-sup',
        warehouse: null,
        code: 'VIRT-SUPPLIER',
        parent_id: null,
        type: 'VIRTUAL_SUPPLIER',
        is_system: true,
        is_usable: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'loc-sys-cust',
        warehouse: null,
        code: 'VIRT-CUSTOMER',
        parent_id: null,
        type: 'VIRTUAL_CUSTOMER',
        is_system: true,
        is_usable: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'loc-stock-1',
        warehouse: { id: 'wh-1', code: 'WH1', name: 'Main Warehouse' },
        code: 'A-01-01-01',
        parent_id: null,
        type: 'STOCK',
        is_system: false,
        is_usable: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'loc-stock-2',
        warehouse: { id: 'wh-1', code: 'WH1', name: 'Main Warehouse' },
        code: 'A-01-01-02',
        parent_id: null,
        type: 'STOCK',
        is_system: false,
        is_usable: true,
        used: false,
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    partners: [
      { id: 'partner-sup', code: 'SUP-TEST', name: 'Test Supplier' },
      { id: 'partner-cust', code: 'CUST-TEST', name: 'Test Customer' },
    ],
    receipts: [],
    deliveries: [],
    transfers: [],
    docSeq: {},
    hus: [],
    quants: [],
    moves: [],
    operationTypeRcv: {
      id: 'optype-rcv',
      code: 'RCV_SUPPLIER',
      name: 'Receipt from Supplier',
      default_src_location_id: 'loc-sys-sup',
    },
    operationTypeOut: {
      id: 'optype-out',
      code: 'OUT_DELIVERY',
      name: 'Customer Delivery',
      default_dest_location_id: 'loc-sys-cust',
    },
    operationTypeTrf: {
      id: 'optype-trf',
      code: 'INT_TRANSFER',
      name: 'Bin-to-Bin Transfer',
    },
    files: new Map(),
  };
}

const UOMS: Record<string, { id: string; name: string }> = {
  PCS: { id: 'uom-pcs', name: 'Pieces' },
  KG: { id: 'uom-kg', name: 'Kilogram' },
};

/** FileStorage palsu (in-memory). `failNext` = simulasi kegagalan tulis. */
export function storage(w: World): FileStorage & { failNext?: boolean } {
  return {
    async save(f) {
      if (this.failNext) throw new Error('disk penuh');
      const key = `${f.folder}/f${w.files.size + 1}.${f.ext}`;
      w.files.set(key, f.bytes);
      return { key, url: `/api/v1/files/${key}` };
    },
    async remove(key) {
      w.files.delete(key);
    },
  };
}

export function uow(w: World): UnitOfWork {
  const repos: Repos = {
    users: {
      findByUsername: async (u) => w.users.find((x) => x.username === u) ?? null,
      findById: async (id) => w.users.find((x) => x.id === id) ?? null,
      recordLoginSuccess: async (id, _at, h) => {
        const u = w.users.find((x) => x.id === id)!;
        u.failedLoginCount = 0;
        u.lockedUntil = null;
        if (h) u.passwordHash = h;
      },
      recordLoginFailure: async (id, c, l) => {
        const u = w.users.find((x) => x.id === id)!;
        u.failedLoginCount = c;
        u.lockedUntil = l;
      },
      updatePassword: async (id, h) => {
        w.users.find((x) => x.id === id)!.passwordHash = h;
      },
    },
    access: {
      rolesOf: async (id) => w.roles[id] ?? [],
      menuAccessRows: async (id) =>
        w.users.find((u) => u.id === id)?.status === 'ACTIVE' ? (w.access[id] ?? []) : [],
    },
    settings: { all: async () => w.settings },
    refreshTokens: {
      insert: async (r) => {
        const id = `rt${w.refresh.length + 1}`;
        w.refresh.push({
          id,
          userId: r.userId,
          familyId: r.familyId,
          hash: r.tokenHash,
          replacedBy: null,
          usedAt: null,
          revoked: false,
          expiresAt: r.expiresAt,
        });
        return id;
      },
      lockByHash: async (h) => w.refresh.find((x) => x.hash === h) ?? null,
      markUsed: async (id, by, at) => {
        const r = w.refresh.find((x) => x.id === id)!;
        r.usedAt = at;
        r.replacedBy = by;
      },
      revokeFamily: async (f) => {
        w.refresh.filter((x) => x.familyId === f).forEach((x) => (x.revoked = true));
      },
      revokeAllForUser: async (u) => {
        w.refresh.filter((x) => x.userId === u).forEach((x) => (x.revoked = true));
      },
    },
    audit: {
      log: async (e) => {
        w.audit.push(e);
      },
    },
    // Users admin diuji di integrasi (SQL nyata); unit test tidak memakainya.
    userAdmin: new Proxy({} as Repos['userAdmin'], {
      get: () => () => Promise.reject(new Error('userAdmin tidak di-fake')),
    }),
    products: {
      list: async (q) => {
        const rows = w.products.filter(
          (p) =>
            (!q.uom_code || p.uom.code === q.uom_code) &&
            (!q.traceability || p.traceability === q.traceability),
        );
        return { rows, total: rows.length };
      },
      findById: async (id) => w.products.find((p) => p.id === id) ?? null,
      findOptionByCode: async (code) => {
        const p =
          w.products.find((x) => x.barcode === code) ??
          w.products.find((x) => x.code === code.toUpperCase());
        return p ? { id: p.id, code: p.code, name: p.name } : null;
      },
      uomIdByCode: async (code) => UOMS[code]?.id ?? null,
      barcodeExists: async (b) => w.products.some((p) => p.barcode === b),
      insert: async (p, by) => {
        const n = w.products.length + 1;
        const id = `p${n}`;
        const [code, u] = Object.entries(UOMS).find(([, x]) => x.id === p.uomId)!;
        const now = new Date().toISOString();
        w.products.push({
          id,
          code: `PRD-${String(n).padStart(6, '0')}`,
          name: p.name,
          description: p.description ?? null,
          picture_url: p.pictureUrl,
          uom: { id: u.id, code, name: u.name },
          traceability: p.traceability,
          barcode: p.barcode ?? null,
          created_by: { id: by, username: by },
          created_at: now,
          updated_at: now,
        });
        return id;
      },
    },
    uom: {
      listCategories: async () =>
        w.uomCategories.map((c) => {
          const uoms = w.uoms
            .filter((u) => u.category.id === c.id)
            .map((u) => ({
              id: u.id,
              code: u.code,
              name: u.name,
              is_reference: u.is_reference,
              is_active: u.is_active,
            }));
          return { ...c, uom_count: uoms.length, uoms };
        }),
      findCategoryById: async (id) => {
        const c = w.uomCategories.find((x) => x.id === id);
        if (!c) return null;
        const uoms = w.uoms
          .filter((u) => u.category.id === c.id)
          .map((u) => ({
            id: u.id,
            code: u.code,
            name: u.name,
            is_reference: u.is_reference,
            is_active: u.is_active,
          }));
        return { ...c, uom_count: uoms.length, uoms };
      },
      categoryCodeExists: async (code) => w.uomCategories.some((c) => c.code === code),
      insertCategory: async (p) => {
        const id = `cat-${p.code.toLowerCase()}`;
        w.uomCategories.push({
          id,
          code: p.code,
          name: p.name,
          uom_count: 0,
          uoms: [],
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateCategory: async (id, p) => {
        const c = w.uomCategories.find((x) => x.id === id)!;
        if (p.name !== undefined) c.name = p.name;
      },
      lockCategory: async (id) => w.uomCategories.some((c) => c.id === id),
      deleteCategory: async (id) => {
        w.uomCategories = w.uomCategories.filter((c) => c.id !== id);
      },
      list: async (q) => {
        let rows = [...w.uoms];
        if (q.category_id) rows = rows.filter((u) => u.category.id === q.category_id);
        if (q.active === true) rows = rows.filter((u) => u.is_active);
        if (q.active === false) rows = rows.filter((u) => !u.is_active);
        return { rows, total: rows.length };
      },
      listOptions: async () =>
        w.uoms.filter((u) => u.is_active).map((u) => ({ code: u.code, name: u.name })),
      findById: async (id) => w.uoms.find((u) => u.id === id) ?? null,
      findByCode: async (code) => w.uoms.find((u) => u.code === code) ?? null,
      codeExists: async (code) => w.uoms.some((u) => u.code === code),
      findReferenceInCategory: async (categoryId) => {
        const u = w.uoms.find((x) => x.category.id === categoryId && x.is_reference);
        return u ? { id: u.id, code: u.code } : null;
      },
      countInCategory: async (categoryId) =>
        w.uoms.filter((u) => u.category.id === categoryId).length,
      insert: async (p) => {
        const cat = w.uomCategories.find((c) => c.id === p.category_id)!;
        const id = `uom-${p.code.toLowerCase()}`;
        const odoo = toOdooTypeRatio(p.ratio_to_ref, p.is_reference);
        w.uoms.push({
          id,
          code: p.code,
          name: p.name,
          category: { id: cat.id, code: cat.code, name: cat.name },
          ratio_to_ref: String(p.ratio_to_ref),
          is_reference: p.is_reference,
          uom_type: odoo.uom_type,
          ratio: formatUomQty(odoo.ratio),
          is_active: true,
          used: false,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      update: async (id, p) => {
        const u = w.uoms.find((x) => x.id === id)!;
        if (p.name !== undefined) u.name = p.name;
        if (p.ratio_to_ref !== undefined) u.ratio_to_ref = String(p.ratio_to_ref);
        if (p.is_reference !== undefined) u.is_reference = p.is_reference;
        if (p.is_active !== undefined) u.is_active = p.is_active;
        if (p.category_id !== undefined) {
          const cat = w.uomCategories.find((c) => c.id === p.category_id)!;
          u.category = { id: cat.id, code: cat.code, name: cat.name };
        }
        if (p.ratio_to_ref !== undefined || p.is_reference !== undefined) {
          const odoo = toOdooTypeRatio(Number(u.ratio_to_ref), u.is_reference);
          u.uom_type = odoo.uom_type;
          u.ratio = formatUomQty(odoo.ratio);
        }
      },
      lock: async (id) => w.uoms.some((u) => u.id === id),
      delete: async (id) => {
        w.uoms = w.uoms.filter((u) => u.id !== id);
      },
    },
    sites: {
      listSites: async () =>
        w.sites.map((s) => ({
          ...s,
          warehouses: w.warehouses.filter((wh) => wh.site_id === s.id),
        })),
      findSiteById: async (id) => {
        const s = w.sites.find((x) => x.id === id);
        if (!s) return null;
        return { ...s, warehouses: w.warehouses.filter((wh) => wh.site_id === s.id) };
      },
      siteCodeExists: async (code) => w.sites.some((s) => s.code === code),
      insertSite: async (p) => {
        const id = `site-${p.code.toLowerCase()}`;
        w.sites.push({
          id,
          code: p.code,
          name: p.name,
          address: p.address ?? null,
          warehouses: [],
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateSite: async (id, p) => {
        const s = w.sites.find((x) => x.id === id)!;
        if (p.name !== undefined) s.name = p.name;
        if (p.address !== undefined) s.address = p.address;
      },
      lockSite: async (id) => w.sites.some((s) => s.id === id),
      deleteSite: async (id) => {
        w.sites = w.sites.filter((s) => s.id !== id);
      },
      countWarehousesBySite: async (siteId) =>
        w.warehouses.filter((wh) => wh.site_id === siteId).length,
      listWarehouseOptions: async () =>
        w.warehouses.map((wh) => {
          const s = w.sites.find((x) => x.id === wh.site_id)!;
          return {
            id: wh.id,
            code: wh.code,
            name: wh.name,
            timezone: wh.timezone,
            site: { id: s.id, code: s.code, name: s.name },
          };
        }),
      findWarehouseById: async (id) => w.warehouses.find((wh) => wh.id === id) ?? null,
      warehouseCodeExists: async (code) => w.warehouses.some((wh) => wh.code === code),
      insertWarehouse: async (p) => {
        const id = `wh-${p.code.toLowerCase()}`;
        w.warehouses.push({
          id,
          site_id: p.site_id,
          code: p.code,
          name: p.name,
          timezone: p.timezone,
          location_count: 0,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateWarehouse: async (id, p) => {
        const wh = w.warehouses.find((x) => x.id === id)!;
        if (p.name !== undefined) wh.name = p.name;
        if (p.timezone !== undefined) wh.timezone = p.timezone;
      },
      lockWarehouse: async (id) => w.warehouses.some((wh) => wh.id === id),
      deleteWarehouse: async (id) => {
        w.warehouses = w.warehouses.filter((wh) => wh.id !== id);
      },
      warehouseInUse: async (id) => w.locations.some((l) => l.warehouse?.id === id),
    },
    locations: {
      list: async (q) => {
        let rows = [...w.locations];
        if (!q.include_system) rows = rows.filter((l) => !l.is_system);
        if (q.warehouse_id) rows = rows.filter((l) => l.warehouse?.id === q.warehouse_id);
        if (q.type) rows = rows.filter((l) => l.type === q.type);
        if (q.is_usable === true) rows = rows.filter((l) => l.is_usable);
        if (q.is_usable === false) rows = rows.filter((l) => !l.is_usable);
        return { rows, total: rows.length };
      },
      findById: async (id) => w.locations.find((l) => l.id === id) ?? null,
      codeExists: async (warehouseId, code) =>
        w.locations.some(
          (l) => l.code === code && (warehouseId ? l.warehouse?.id === warehouseId : l.is_system),
        ),
      insert: async (p) => {
        const wh = w.warehouses.find((x) => x.id === p.warehouse_id)!;
        const id = `loc-${p.code.toLowerCase()}`;
        w.locations.push({
          id,
          warehouse: { id: wh.id, code: wh.code, name: wh.name },
          code: p.code,
          parent_id: p.parent_id ?? null,
          type: p.type,
          is_system: false,
          is_usable: p.is_usable ?? true,
          used: false,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      update: async (id, p) => {
        const l = w.locations.find((x) => x.id === id)!;
        if (p.parent_id !== undefined) l.parent_id = p.parent_id;
        if (p.is_usable !== undefined) l.is_usable = p.is_usable;
        if (p.type !== undefined) l.type = p.type;
      },
      lock: async (id) => w.locations.some((l) => l.id === id),
      delete: async (id) => {
        w.locations = w.locations.filter((l) => l.id !== id);
      },
      countChildren: async (id) => w.locations.filter((l) => l.parent_id === id).length,
      inUse: async (id) => w.locations.some((l) => l.parent_id === id),
    },
    receipts: {
      list: async (q) => {
        let rows = [...w.receipts];
        if (q.status) rows = rows.filter((r) => r.status === q.status);
        if (q.warehouse_id) rows = rows.filter((r) => r.warehouse.id === q.warehouse_id);
        if (q.q) rows = rows.filter((r) => r.ref_no.includes(q.q!));
        return { rows, total: rows.length };
      },
      listPutaway: async (q) => {
        let rows = w.receipts.filter(
          (r) => r.status === 'IN_PROGRESS' && r.submitted_at,
        ) as PutawayReceiptDto[];
        if (q.warehouse_id) rows = rows.filter((r) => r.warehouse.id === q.warehouse_id);
        return { rows, total: rows.length };
      },
      findById: async (id) => w.receipts.find((r) => r.id === id) ?? null,
      lock: async (id) => w.receipts.some((r) => r.id === id),
      findPartnerById: async (id) => w.partners.find((p) => p.id === id) ?? null,
      findOperationTypeByCode: async (code) =>
        code === w.operationTypeRcv.code ? w.operationTypeRcv : null,
      findSystemLocationId: async (code) =>
        w.locations.find((l) => l.code === code && l.is_system)?.id ?? null,
      nextDocSeq: async (scope, year) => {
        const k = `${scope}:${year}`;
        w.docSeq[k] = (w.docSeq[k] ?? 0) + 1;
        return w.docSeq[k]!;
      },
      insertReceipt: async (p) => {
        const wh = w.warehouses.find((x) => x.id === p.warehouseId)!;
        const id = `rcv-${w.receipts.length + 1}`;
        w.receipts.push({
          id,
          ref_no: p.refNo,
          status: 'DRAFT',
          warehouse: { id: wh.id, code: wh.code, name: wh.name },
          partner: p.partnerId
            ? (() => {
                const pt = w.partners.find((x) => x.id === p.partnerId)!;
                return { id: pt.id, code: pt.code, name: pt.name };
              })()
            : null,
          operation_type: {
            id: w.operationTypeRcv.id,
            code: w.operationTypeRcv.code,
            name: w.operationTypeRcv.name,
          },
          lines: [],
          submitted_at: null,
          confirmed_at: null,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateReceiptHeader: async (id, p) => {
        const r = w.receipts.find((x) => x.id === id)!;
        if (p.partner_id !== undefined) {
          r.partner = p.partner_id
            ? (() => {
                const pt = w.partners.find((x) => x.id === p.partner_id)!;
                return { id: pt.id, code: pt.code, name: pt.name };
              })()
            : null;
        }
      },
      cancelReceipt: async (id) => {
        const r = w.receipts.find((x) => x.id === id)!;
        r.status = 'CANCELLED';
        r.lines.forEach((l) => {
          l.status = 'CANCELLED';
        });
      },
      insertLine: async (p) => {
        const prod = w.products.find((x) => x.id === p.productId)!;
        const u = w.uoms.find((x) => x.id === p.uomId)!;
        const lineId = `line-${Math.random().toString(36).slice(2, 9)}`;
        const rec = w.receipts.find((x) => x.id === p.operationId)!;
        rec.lines.push({
          id: lineId,
          product: {
            id: prod.id,
            code: prod.code,
            name: prod.name,
            traceability: prod.traceability,
          },
          qty: p.qty,
          qty_base: p.qtyBase,
          uom: { id: u.id, code: u.code, name: u.name },
          hu: null,
          to_location: null,
          status: 'PENDING',
        });
        return lineId;
      },
      setLineQty: async (lineId, p) => {
        const l = w.receipts.flatMap((x) => x.lines).find((x) => x.id === lineId)!;
        Object.assign(l, { qty: p.qty, qty_base: p.qtyBase });
      },
      deleteLine: async (lineId, operationId) => {
        const rec = w.receipts.find((x) => x.id === operationId)!;
        rec.lines = rec.lines.filter((l) => l.id !== lineId);
      },
      markSubmitted: async (id, at) => {
        const r = w.receipts.find((x) => x.id === id)!;
        r.status = 'IN_PROGRESS';
        r.submitted_at = at.toISOString();
      },
      markConfirmed: async (id, at) => {
        const r = w.receipts.find((x) => x.id === id)!;
        r.status = 'DONE';
        r.confirmed_at = at.toISOString();
      },
      insertHu: async (p) => {
        const id = `hu-${w.hus.length + 1}`;
        w.hus.push({
          id,
          code: p.code,
          status: p.status,
          productId: p.productId,
          locationId: null,
        });
        return id;
      },
      setLineHu: async (lineId, huId, _from) => {
        const line = w.receipts.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        const hu = w.hus.find((h) => h.id === huId)!;
        line.hu = { id: hu.id, code: hu.code, status: hu.status as 'PENDING' };
      },
      updateLinePutaway: async (lineId, locationId) => {
        const loc = w.locations.find((l) => l.id === locationId)!;
        const line = w.receipts.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.to_location = { id: loc.id, code: loc.code };
      },
      setLineDone: async (lineId, qtyDoneBase) => {
        const line = w.receipts.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.status = 'DONE';
        void qtyDoneBase;
      },
      updateHuOnConfirm: async (huId, locationId, productId) => {
        const hu = w.hus.find((h) => h.id === huId)!;
        hu.status = 'INTACT';
        hu.locationId = locationId;
        hu.productId = productId;
      },
      addQuantAvailable: async (p) => {
        const ex = w.quants.find(
          (q) => q.productId === p.productId && q.locationId === p.locationId && q.huId === p.huId,
        );
        if (ex) ex.qty = String(Number(ex.qty) + Number(p.qty));
        else w.quants.push({ ...p });
      },
      insertStockMove: async ({ huId, fromLocationId, toLocationId, qty, uomId }) => {
        w.moves.push({ huId, fromLocationId, toLocationId, qty, uomId });
      },
    },
    deliveries: {
      list: async (q) => {
        let rows = [...w.deliveries];
        if (q.status) rows = rows.filter((r) => r.status === q.status);
        if (q.warehouse_id) rows = rows.filter((r) => r.warehouse.id === q.warehouse_id);
        if (q.q) rows = rows.filter((r) => r.ref_no.includes(q.q!));
        return { rows, total: rows.length };
      },
      listQueue: async (q) => {
        let rows = w.deliveries.filter(
          (r) => r.status === 'READY' && r.submitted_at,
        ) as DeliveryQueueDto[];
        if (q.warehouse_id) rows = rows.filter((r) => r.warehouse.id === q.warehouse_id);
        return { rows, total: rows.length };
      },
      findById: async (id) => w.deliveries.find((r) => r.id === id) ?? null,
      lock: async (id) => w.deliveries.some((r) => r.id === id),
      findPartnerById: async (id) => w.partners.find((p) => p.id === id) ?? null,
      findOperationTypeByCode: async (code) =>
        code === w.operationTypeOut.code ? w.operationTypeOut : null,
      findSystemLocationId: async (code) =>
        w.locations.find((l) => l.code === code && l.is_system)?.id ?? null,
      nextDocSeq: async (scope, year) => {
        const k = `${scope}:${year}`;
        w.docSeq[k] = (w.docSeq[k] ?? 0) + 1;
        return w.docSeq[k]!;
      },
      insertDelivery: async (p) => {
        const wh = w.warehouses.find((x) => x.id === p.warehouseId)!;
        const id = `dlv-${w.deliveries.length + 1}`;
        w.deliveries.push({
          id,
          ref_no: p.refNo,
          status: 'DRAFT',
          warehouse: { id: wh.id, code: wh.code, name: wh.name },
          partner: p.partnerId
            ? (() => {
                const pt = w.partners.find((x) => x.id === p.partnerId)!;
                return { id: pt.id, code: pt.code, name: pt.name };
              })()
            : null,
          operation_type: {
            id: w.operationTypeOut.id,
            code: w.operationTypeOut.code,
            name: w.operationTypeOut.name,
          },
          lines: [],
          submitted_at: null,
          confirmed_at: null,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateDeliveryHeader: async (id, p) => {
        const r = w.deliveries.find((x) => x.id === id)!;
        if (p.partner_id !== undefined) {
          r.partner = p.partner_id
            ? (() => {
                const pt = w.partners.find((x) => x.id === p.partner_id)!;
                return { id: pt.id, code: pt.code, name: pt.name };
              })()
            : null;
        }
      },
      cancelDelivery: async (id) => {
        const r = w.deliveries.find((x) => x.id === id)!;
        r.status = 'CANCELLED';
        r.lines.forEach((l) => (l.status = 'CANCELLED'));
      },
      insertLine: async (p) => {
        const r = w.deliveries.find((x) => x.id === p.operationId)!;
        const prod = w.products.find((x) => x.id === p.productId)!;
        const um = w.uoms.find((x) => x.id === p.uomId)!;
        const lineId = `${r.id}-l${r.lines.length + 1}`;
        r.lines.push({
          id: lineId,
          product: {
            id: prod.id,
            code: prod.code,
            name: prod.name,
            traceability: prod.traceability,
          },
          qty: p.qty,
          qty_base: p.qtyBase,
          uom: { id: um.id, code: um.code, name: um.name },
          hu: null,
          from_location: null,
          status: 'PENDING',
        });
        return lineId;
      },
      setLineQty: async (lineId, p) => {
        const l = w.deliveries.flatMap((x) => x.lines).find((x) => x.id === lineId)!;
        Object.assign(l, { qty: p.qty, qty_base: p.qtyBase });
      },
      deleteLine: async (lineId, operationId) => {
        const r = w.deliveries.find((x) => x.id === operationId)!;
        r.lines = r.lines.filter((l) => l.id !== lineId);
      },
      setLineFromLocation: async (lineId, locationId) => {
        const loc = w.locations.find((l) => l.id === locationId)!;
        const line = w.deliveries.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.from_location = { id: loc.id, code: loc.code };
      },
      markReady: async (id, at) => {
        const r = w.deliveries.find((x) => x.id === id)!;
        r.status = 'READY';
        r.submitted_at = at.toISOString();
      },
      markConfirmed: async (id, at) => {
        const r = w.deliveries.find((x) => x.id === id)!;
        r.status = 'DONE';
        r.confirmed_at = at.toISOString();
      },
      setLineDone: async (lineId, qtyDoneBase) => {
        const line = w.deliveries.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.status = 'DONE';
        void qtyDoneBase;
      },
      availableQtyAt: async (productId, locationId) =>
        w.quants
          .filter((q) => q.productId === productId && q.locationId === locationId)
          .reduce((s, q) => s + Number(q.qty), 0),
      consumeAvailable: async (p) => {
        const need = Number(p.qty);
        const candidates = w.quants.filter(
          (q) => q.productId === p.productId && q.locationId === p.locationId,
        );
        const total = candidates.reduce((s, q) => s + Number(q.qty), 0);
        if (total + 1e-9 < need) return null;
        let remaining = need;
        const parts: Array<{ huId: string | null; qty: string }> = [];
        for (const q of [...candidates]) {
          if (remaining <= 1e-9) break;
          const take = Math.min(Number(q.qty), remaining);
          const left = Number(q.qty) - take;
          if (left <= 1e-9) w.quants = w.quants.filter((x) => x !== q);
          else q.qty = String(left);
          parts.push({ huId: q.huId, qty: String(take) });
          remaining -= take;
        }
        return parts;
      },
      huHasStock: async (huId) => w.quants.some((q) => q.huId === huId),
      closeHu: async (huId, status) => {
        const hu = w.hus.find((h) => h.id === huId)!;
        hu.status = status;
        hu.locationId = null;
      },
      insertStockMove: async ({ huId, fromLocationId, toLocationId, qty, uomId }) => {
        w.moves.push({ huId, fromLocationId, toLocationId, qty, uomId });
      },
    },
    transfers: {
      list: async (q) => {
        let rows = [...w.transfers];
        if (q.status) rows = rows.filter((r) => r.status === q.status);
        if (q.warehouse_id) rows = rows.filter((r) => r.warehouse.id === q.warehouse_id);
        if (q.q) rows = rows.filter((r) => r.ref_no.includes(q.q!));
        return { rows, total: rows.length };
      },
      findById: async (id) => w.transfers.find((r) => r.id === id) ?? null,
      lock: async (id) => w.transfers.some((r) => r.id === id),
      findOperationTypeByCode: async (code) =>
        code === w.operationTypeTrf.code ? w.operationTypeTrf : null,
      nextDocSeq: async (scope, year) => {
        const k = `${scope}:${year}`;
        w.docSeq[k] = (w.docSeq[k] ?? 0) + 1;
        return w.docSeq[k]!;
      },
      insertTransfer: async (p) => {
        const wh = w.warehouses.find((x) => x.id === p.warehouseId)!;
        const id = `trf-${w.transfers.length + 1}`;
        w.transfers.push({
          id,
          ref_no: p.refNo,
          status: 'DRAFT',
          warehouse: { id: wh.id, code: wh.code, name: wh.name },
          operation_type: {
            id: w.operationTypeTrf.id,
            code: w.operationTypeTrf.code,
            name: w.operationTypeTrf.name,
          },
          lines: [],
          confirmed_at: null,
          created_at: new Date().toISOString(),
        });
        return id;
      },
      updateTransferHeader: async () => {},
      cancelTransfer: async (id) => {
        const r = w.transfers.find((x) => x.id === id)!;
        r.status = 'CANCELLED';
        r.lines.forEach((l) => (l.status = 'CANCELLED'));
      },
      insertLine: async (p) => {
        const r = w.transfers.find((x) => x.id === p.operationId)!;
        const prod = w.products.find((x) => x.id === p.productId)!;
        const um = w.uoms.find((x) => x.id === p.uomId)!;
        const lineId = `${r.id}-l${r.lines.length + 1}`;
        r.lines.push({
          id: lineId,
          product: {
            id: prod.id,
            code: prod.code,
            name: prod.name,
            traceability: prod.traceability,
          },
          qty: p.qty,
          qty_base: p.qtyBase,
          uom: { id: um.id, code: um.code, name: um.name },
          hu: null,
          from_location: null,
          to_location: null,
          status: 'PENDING',
        });
        return lineId;
      },
      setLineQty: async (lineId, p) => {
        const l = w.transfers.flatMap((x) => x.lines).find((x) => x.id === lineId)!;
        Object.assign(l, { qty: p.qty, qty_base: p.qtyBase });
      },
      deleteLine: async (lineId, operationId) => {
        const r = w.transfers.find((x) => x.id === operationId)!;
        r.lines = r.lines.filter((l) => l.id !== lineId);
      },
      setLineFromLocation: async (lineId, locationId) => {
        const loc = w.locations.find((l) => l.id === locationId)!;
        const line = w.transfers.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.from_location = { id: loc.id, code: loc.code };
      },
      setLineToLocation: async (lineId, locationId) => {
        const loc = w.locations.find((l) => l.id === locationId)!;
        const line = w.transfers.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.to_location = { id: loc.id, code: loc.code };
      },
      markConfirmed: async (id, at) => {
        const r = w.transfers.find((x) => x.id === id)!;
        r.status = 'DONE';
        r.confirmed_at = at.toISOString();
      },
      setLineDone: async (lineId, qtyDoneBase) => {
        const line = w.transfers.flatMap((r) => r.lines).find((l) => l.id === lineId)!;
        line.status = 'DONE';
        void qtyDoneBase;
      },
      availableQtyAt: async (productId, locationId) =>
        w.quants
          .filter((q) => q.productId === productId && q.locationId === locationId)
          .reduce((s, q) => s + Number(q.qty), 0),
      consumeAvailable: async (p) => {
        const need = Number(p.qty);
        const candidates = w.quants.filter(
          (q) => q.productId === p.productId && q.locationId === p.locationId,
        );
        const total = candidates.reduce((s, q) => s + Number(q.qty), 0);
        if (total + 1e-9 < need) return null;
        let remaining = need;
        const parts: Array<{ huId: string | null; qty: string }> = [];
        for (const q of [...candidates]) {
          if (remaining <= 1e-9) break;
          const take = Math.min(Number(q.qty), remaining);
          const left = Number(q.qty) - take;
          if (left <= 1e-9) w.quants = w.quants.filter((x) => x !== q);
          else q.qty = String(left);
          parts.push({ huId: q.huId, qty: String(take) });
          remaining -= take;
        }
        return parts;
      },
      addQuantAvailable: async (p) => {
        const ex = w.quants.find(
          (q) => q.productId === p.productId && q.locationId === p.locationId && q.huId === p.huId,
        );
        if (ex) ex.qty = String(Number(ex.qty) + Number(p.qty));
        else w.quants.push({ ...p });
      },
      huHasStock: async (huId) => w.quants.some((q) => q.huId === huId),
      closeHu: async (huId, status) => {
        const hu = w.hus.find((h) => h.id === huId)!;
        hu.status = status;
        hu.locationId = null;
      },
      moveHu: async (huId, locationId) => {
        const hu = w.hus.find((h) => h.id === huId)!;
        hu.locationId = locationId;
        hu.status = 'INTACT';
      },
      insertStockMove: async ({ huId, fromLocationId, toLocationId, qty, uomId }) => {
        w.moves.push({ huId, fromLocationId, toLocationId, qty, uomId });
      },
    },
    stock: {
      list: async (q) => {
        let rows = w.quants.map((qq, i) => {
          const p = w.products.find((x) => x.id === qq.productId)!;
          const loc = w.locations.find((l) => l.id === qq.locationId)!;
          const hu = w.hus.find((h) => h.id === qq.huId);
          return {
            id: `q${i + 1}`,
            product: {
              id: p.id,
              code: p.code,
              name: p.name,
              barcode: p.barcode,
            },
            location: {
              id: loc.id,
              code: loc.code,
              type: loc.type,
              warehouse: loc.warehouse,
            },
            batch: null,
            hu: hu
              ? {
                  id: hu.id,
                  code: hu.code,
                  hu_type: 'PALLET',
                  status: hu.status,
                }
              : null,
            status: 'AVAILABLE' as const,
            qty_base: qq.qty,
            uom: p.uom,
          };
        });
        if (q.warehouse_id) rows = rows.filter((r) => r.location.warehouse?.id === q.warehouse_id);
        if (q.location_id) rows = rows.filter((r) => r.location.id === q.location_id);
        if (q.product_id) rows = rows.filter((r) => r.product.id === q.product_id);
        if (q.status) rows = rows.filter((r) => r.status === q.status);
        if (q.q) {
          const qq = q.q.toLowerCase();
          rows = rows.filter(
            (r) =>
              r.product.code.toLowerCase().includes(qq) ||
              r.product.name.toLowerCase().includes(qq) ||
              r.location.code.toLowerCase().includes(qq) ||
              (r.hu?.code.toLowerCase().includes(qq) ?? false),
          );
        }
        return { rows, total: rows.length };
      },
    },
  };
  return { run: (fn) => fn(repos) };
}
