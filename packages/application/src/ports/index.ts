/**
 * PORT (ADR-002): kontrak yang diimplementasi packages/infrastructure. Application hanya
 * bergantung pada interface ini — tanpa next/*, drizzle, pg.
 *
 * Menambah fitur baru = (1) tambah interface repository di sini, (2) daftarkan di `Repos`,
 * (3) implementasikan di packages/infrastructure/src/repos, (4) wiring di uow.ts.
 */
import type { MenuAccessFlags } from '@wms/domain';
import type {
  ProductCreate,
  ProductDto,
  ProductListQuery,
  ProductOptionDto,
  RoleDto,
  LocationCreate,
  LocationDto,
  LocationListQuery,
  LocationUpdate,
  StockListQuery,
  StockQuantDto,
  SiteCreate,
  SiteDto,
  SiteUpdate,
  UomCategoryCreate,
  UomCategoryDto,
  UomCategoryUpdate,
  UomDto,
  UomListQuery,
  UomOptionDto,
  UomWrite,
  WarehouseCreate,
  WarehouseDto,
  WarehouseOptionDto,
  WarehouseUpdate,
  UserDto,
  UserListQuery,
  UserStatus,
  ReceiptDto,
  ReceiptListQuery,
  ReceiptUpdate,
  PutawayListQuery,
  PutawayReceiptDto,
  DeliveryDto,
  DeliveryListQuery,
  DeliveryQueueDto,
  DeliveryQueueQuery,
  DeliveryUpdate,
  TransferDto,
  TransferListQuery,
  TransferUpdate,
} from '@wms/contracts';

export interface Clock {
  now(): Date;
}

// ── Auth ─────────────────────────────────────────────────────────────────────
export type UserRecord = {
  id: string;
  username: string;
  fullName: string | null;
  passwordHash: string;
  status: UserStatus;
  mustChangePassword: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
};

export interface UserRepository {
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  recordLoginSuccess(id: string, at: Date, newPasswordHash?: string): Promise<void>;
  recordLoginFailure(id: string, failedCount: number, lockedUntil: Date | null): Promise<void>;
  updatePassword(id: string, hash: string): Promise<void>;
}

export interface AccessRepository {
  rolesOf(userId: string): Promise<string[]>;
  /** Baris role_menu_access semua role user (belum di-merge); kosong bila user bukan ACTIVE. */
  menuAccessRows(userId: string): Promise<Array<{ menuCode: string } & MenuAccessFlags>>;
}

export interface SettingsRepository {
  all(): Promise<Record<string, { value: string | null; dataType: string }>>;
}

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  familyId: string;
  replacedBy: string | null;
  usedAt: Date | null;
  revoked: boolean;
  expiresAt: Date;
};

export interface RefreshTokenRepository {
  insert(r: {
    userId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
  }): Promise<string>;
  /** Harus mengunci baris (FOR UPDATE) agar rotasi paralel terserialisasi. */
  lockByHash(hash: string): Promise<RefreshTokenRecord | null>;
  markUsed(id: string, replacedBy: string, at: Date): Promise<void>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  revokeAllForUser(userId: string, at: Date): Promise<void>;
}

export type AuditEntry = {
  userId: string | null;
  entity: string;
  entityId?: string | null;
  action: string;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

export interface AuditRepository {
  log(e: AuditEntry): Promise<void>;
}

// ── Users (admin) ────────────────────────────────────────────────────────────
export interface UserAdminRepository {
  list(q: UserListQuery): Promise<{ rows: UserDto[]; total: number }>;
  get(id: string): Promise<UserDto | null>;
  /** FOR UPDATE app_user — serialisasi aksi admin pada user yang sama. */
  lock(id: string): Promise<boolean>;
  identityTaken(
    p: { username?: string; email?: string | null },
    exceptId?: string,
  ): Promise<boolean>;
  insert(u: {
    username: string;
    fullName: string | null;
    email: string | null;
    passwordHash: string;
  }): Promise<string>;
  update(id: string, p: { fullName?: string | null; email?: string | null }): Promise<void>;
  /** ACTIVE juga mengosongkan failed_login_count & locked_until (= unlock). */
  setStatus(id: string, status: UserStatus): Promise<void>;
  /** Reset oleh admin: must_change_password = true. */
  resetPassword(id: string, hash: string): Promise<void>;
  setRoles(id: string, roleIds: string[]): Promise<void>;
  /** Jumlah user ACTIVE yang masih punya hak view+edit menu admin_users. */
  adminCount(): Promise<number>;
  listRoles(): Promise<RoleDto[]>;
  rolesExist(ids: string[]): Promise<boolean>;
}

// ── Master Data: Products ────────────────────────────────────────────────────
export type ProductInsert = Omit<ProductCreate, 'uom_code'> & {
  uomId: string;
  pictureUrl: string | null;
};

export interface ProductRepository {
  list(q: ProductListQuery): Promise<{ rows: ProductDto[]; total: number }>;
  findById(id: string): Promise<ProductDto | null>;
  /** Produk yang barcode-nya, atau Product ID-nya (huruf besar/kecil bebas), persis sama; barcode didahulukan. */
  findOptionByCode(code: string): Promise<ProductOptionDto | null>;
  /** id UOM aktif berdasarkan kode (PCS, KG, ...) — null bila tidak ada / nonaktif. */
  uomIdByCode(code: string): Promise<string | null>;
  barcodeExists(barcode: string): Promise<boolean>;
  /** Product ID (`code`) diisi otomatis oleh DB. */
  insert(p: ProductInsert, createdBy: string): Promise<string>;
}

// ── Master Data: UOM ─────────────────────────────────────────────────────────
export interface UomRepository {
  listCategories(): Promise<UomCategoryDto[]>;
  findCategoryById(id: string): Promise<UomCategoryDto | null>;
  categoryCodeExists(code: string): Promise<boolean>;
  insertCategory(p: UomCategoryCreate): Promise<string>;
  updateCategory(id: string, p: UomCategoryUpdate): Promise<void>;
  lockCategory(id: string): Promise<boolean>;
  deleteCategory(id: string): Promise<void>;

  list(q: UomListQuery): Promise<{ rows: UomDto[]; total: number }>;
  listOptions(): Promise<UomOptionDto[]>;
  findById(id: string): Promise<UomDto | null>;
  findByCode(code: string): Promise<UomDto | null>;
  codeExists(code: string): Promise<boolean>;
  findReferenceInCategory(categoryId: string): Promise<{ id: string; code: string } | null>;
  countInCategory(categoryId: string): Promise<number>;
  insert(p: UomWrite): Promise<string>;
  update(
    id: string,
    p: Partial<Pick<UomWrite, 'name' | 'category_id' | 'ratio_to_ref' | 'is_reference'>> & {
      is_active?: boolean;
    },
  ): Promise<void>;
  lock(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
}

// ── Master Data: Sites & Warehouses ──────────────────────────────────────────
export interface SiteRepository {
  listSites(): Promise<SiteDto[]>;
  findSiteById(id: string): Promise<SiteDto | null>;
  siteCodeExists(code: string): Promise<boolean>;
  insertSite(p: SiteCreate): Promise<string>;
  updateSite(id: string, p: SiteUpdate): Promise<void>;
  lockSite(id: string): Promise<boolean>;
  deleteSite(id: string): Promise<void>;
  countWarehousesBySite(siteId: string): Promise<number>;

  listWarehouseOptions(): Promise<WarehouseOptionDto[]>;
  findWarehouseById(id: string): Promise<WarehouseDto | null>;
  warehouseCodeExists(code: string): Promise<boolean>;
  insertWarehouse(p: WarehouseCreate): Promise<string>;
  updateWarehouse(id: string, p: WarehouseUpdate): Promise<void>;
  lockWarehouse(id: string): Promise<boolean>;
  deleteWarehouse(id: string): Promise<void>;
  /** true bila gudang masih dirujuk (lokasi/ops/user) — sekarang selalu false sampai master lokasi ada. */
  warehouseInUse(id: string): Promise<boolean>;
}

// ── Master Data: Locations ───────────────────────────────────────────────────
export interface LocationRepository {
  list(q: LocationListQuery): Promise<{ rows: LocationDto[]; total: number }>;
  findById(id: string): Promise<LocationDto | null>;
  codeExists(warehouseId: string | null, code: string): Promise<boolean>;
  insert(p: LocationCreate): Promise<string>;
  update(id: string, p: LocationUpdate): Promise<void>;
  lock(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
  countChildren(id: string): Promise<number>;
  /** true bila sudah punya stok/operasi — sekarang = punya anak saja. */
  inUse(id: string): Promise<boolean>;
}

// ── Inbound: Receipts ────────────────────────────────────────────────────────
export interface ReceiptRepository {
  list(q: ReceiptListQuery): Promise<{ rows: ReceiptDto[]; total: number }>;
  listPutaway(q: PutawayListQuery): Promise<{ rows: PutawayReceiptDto[]; total: number }>;
  findById(id: string): Promise<ReceiptDto | null>;
  lock(id: string): Promise<boolean>;
  findPartnerById(id: string): Promise<{ id: string; code: string; name: string } | null>;
  findOperationTypeByCode(code: string): Promise<{
    id: string;
    code: string;
    name: string;
    default_src_location_id: string | null;
  } | null>;
  findSystemLocationId(code: string): Promise<string | null>;
  nextDocSeq(scope: string, year: number): Promise<number>;
  insertReceipt(p: {
    operationTypeId: string;
    refNo: string;
    warehouseId: string;
    partnerId: string | null;
    note: string | null;
    createdBy: string;
  }): Promise<string>;
  updateReceiptHeader(id: string, p: ReceiptUpdate): Promise<void>;
  cancelReceipt(id: string, actor: string): Promise<void>;
  insertLine(p: {
    operationId: string;
    productId: string;
    qty: string;
    qtyBase: string;
    uomId: string;
  }): Promise<string>;
  setLineQty(lineId: string, p: { qty: string; qtyBase: string }): Promise<void>;
  deleteLine(lineId: string, operationId: string): Promise<void>;
  markSubmitted(id: string, at: Date): Promise<void>;
  markConfirmed(id: string, at: Date): Promise<void>;
  insertHu(p: {
    code: string;
    huType: 'PALLET';
    productId: string;
    status: 'PENDING';
  }): Promise<string>;
  setLineHu(lineId: string, huId: string, fromLocationId: string): Promise<void>;
  updateLinePutaway(lineId: string, locationId: string): Promise<void>;
  setLineDone(lineId: string, qtyDoneBase: string): Promise<void>;
  updateHuOnConfirm(huId: string, locationId: string, productId: string): Promise<void>;
  addQuantAvailable(p: {
    productId: string;
    locationId: string;
    huId: string;
    qty: string;
  }): Promise<void>;
  insertStockMove(p: {
    operationId: string;
    productId: string;
    huId: string;
    fromLocationId: string;
    toLocationId: string;
    fromStatus: null;
    toStatus: 'AVAILABLE';
    qty: string;
    uomId: string;
    userId: string;
    movedAt: Date;
  }): Promise<void>;
}

// ── Outbound: Deliveries ─────────────────────────────────────────────────────
export interface DeliveryRepository {
  list(q: DeliveryListQuery): Promise<{ rows: DeliveryDto[]; total: number }>;
  listQueue(q: DeliveryQueueQuery): Promise<{ rows: DeliveryQueueDto[]; total: number }>;
  findById(id: string): Promise<DeliveryDto | null>;
  lock(id: string): Promise<boolean>;
  findPartnerById(id: string): Promise<{ id: string; code: string; name: string } | null>;
  findOperationTypeByCode(code: string): Promise<{
    id: string;
    code: string;
    name: string;
    default_dest_location_id: string | null;
  } | null>;
  findSystemLocationId(code: string): Promise<string | null>;
  nextDocSeq(scope: string, year: number): Promise<number>;
  insertDelivery(p: {
    operationTypeId: string;
    refNo: string;
    warehouseId: string;
    partnerId: string | null;
    note: string | null;
    createdBy: string;
  }): Promise<string>;
  updateDeliveryHeader(id: string, p: DeliveryUpdate): Promise<void>;
  cancelDelivery(id: string, actor: string): Promise<void>;
  insertLine(p: {
    operationId: string;
    productId: string;
    qty: string;
    qtyBase: string;
    uomId: string;
  }): Promise<string>;
  setLineQty(lineId: string, p: { qty: string; qtyBase: string }): Promise<void>;
  deleteLine(lineId: string, operationId: string): Promise<void>;
  setLineFromLocation(lineId: string, locationId: string): Promise<void>;
  markReady(id: string, at: Date): Promise<void>;
  markConfirmed(id: string, at: Date): Promise<void>;
  setLineDone(lineId: string, qtyDoneBase: string): Promise<void>;
  /** Qty AVAILABLE di bin untuk produk (tanpa lock). */
  availableQtyAt(productId: string, locationId: string): Promise<number>;
  /**
   * Kurangi quant AVAILABLE di bin (FOR UPDATE). null bila stok kurang.
   * Mengembalikan potongan per HU yang dikonsumsi.
   */
  consumeAvailable(p: {
    productId: string;
    locationId: string;
    qty: string;
  }): Promise<Array<{ huId: string | null; qty: string }> | null>;
  /** Apakah LPN masih berisi stok, di bin dan status mana pun. */
  huHasStock(huId: string): Promise<boolean>;
  /** LPN terkirim utuh (SHIPPED) atau habis (EMPTY); lokasinya dikosongkan. */
  closeHu(huId: string, status: 'SHIPPED' | 'EMPTY'): Promise<void>;
  insertStockMove(p: {
    operationId: string;
    productId: string;
    huId: string | null;
    fromLocationId: string;
    toLocationId: string;
    fromStatus: 'AVAILABLE';
    toStatus: 'AVAILABLE';
    qty: string;
    uomId: string;
    userId: string;
    movedAt: Date;
  }): Promise<void>;
}

// ── Internal: Transfers ──────────────────────────────────────────────────────
export interface TransferRepository {
  list(q: TransferListQuery): Promise<{ rows: TransferDto[]; total: number }>;
  findById(id: string): Promise<TransferDto | null>;
  lock(id: string): Promise<boolean>;
  findOperationTypeByCode(code: string): Promise<{ id: string; code: string; name: string } | null>;
  nextDocSeq(scope: string, year: number): Promise<number>;
  insertTransfer(p: {
    operationTypeId: string;
    refNo: string;
    warehouseId: string;
    note: string | null;
    createdBy: string;
  }): Promise<string>;
  updateTransferHeader(id: string, p: TransferUpdate): Promise<void>;
  cancelTransfer(id: string, actor: string): Promise<void>;
  insertLine(p: {
    operationId: string;
    productId: string;
    qty: string;
    qtyBase: string;
    uomId: string;
  }): Promise<string>;
  setLineQty(lineId: string, p: { qty: string; qtyBase: string }): Promise<void>;
  deleteLine(lineId: string, operationId: string): Promise<void>;
  setLineFromLocation(lineId: string, locationId: string): Promise<void>;
  setLineToLocation(lineId: string, locationId: string): Promise<void>;
  markConfirmed(id: string, at: Date): Promise<void>;
  setLineDone(lineId: string, qtyDoneBase: string): Promise<void>;
  availableQtyAt(productId: string, locationId: string): Promise<number>;
  consumeAvailable(p: {
    productId: string;
    locationId: string;
    qty: string;
  }): Promise<Array<{ huId: string | null; qty: string }> | null>;
  addQuantAvailable(p: {
    productId: string;
    locationId: string;
    huId: string | null;
    qty: string;
  }): Promise<void>;
  /** Apakah LPN masih berisi stok, di bin dan status mana pun. */
  huHasStock(huId: string): Promise<boolean>;
  /** LPN terkirim utuh (SHIPPED) atau habis (EMPTY); lokasinya dikosongkan. */
  closeHu(huId: string, status: 'SHIPPED' | 'EMPTY'): Promise<void>;
  /** LPN utuh pindah bin. */
  moveHu(huId: string, locationId: string): Promise<void>;
  insertStockMove(p: {
    operationId: string;
    productId: string;
    huId: string | null;
    fromLocationId: string;
    toLocationId: string;
    fromStatus: 'AVAILABLE';
    toStatus: 'AVAILABLE';
    qty: string;
    uomId: string;
    userId: string;
    movedAt: Date;
  }): Promise<void>;
}

// ── Inventory: Stock on Hand ─────────────────────────────────────────────────
export interface StockRepository {
  list(q: StockListQuery): Promise<{ rows: StockQuantDto[]; total: number }>;
}

/** Semua repository berbagi SATU transaksi (UnitOfWork). */
export type Repos = {
  users: UserRepository;
  access: AccessRepository;
  settings: SettingsRepository;
  refreshTokens: RefreshTokenRepository;
  audit: AuditRepository;
  userAdmin: UserAdminRepository;
  products: ProductRepository;
  uom: UomRepository;
  sites: SiteRepository;
  locations: LocationRepository;
  receipts: ReceiptRepository;
  deliveries: DeliveryRepository;
  transfers: TransferRepository;
  stock: StockRepository;
};

export interface UnitOfWork {
  /** Menjalankan fn dalam satu transaksi DB; rollback bila melempar. */
  run<T>(fn: (repos: Repos) => Promise<T>): Promise<T>;
}

/**
 * Penyimpanan file (gambar produk, dst.). DB hanya menyimpan `url` hasil `save`.
 * Adapter saat ini: disk lokal (UPLOAD_DIR) — bisa diganti S3/MinIO/R2 tanpa mengubah use-case.
 * BUKAN bagian transaksi DB → use-case wajib menghapus file bila transaksi gagal (kompensasi).
 */
export interface FileStorage {
  save(f: {
    folder: string;
    ext: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<{ key: string; url: string }>;
  remove(key: string): Promise<void>;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<{ ok: boolean; needsRehash: boolean }>;
  /** Hash tiruan untuk menyamakan waktu respons saat username tak dikenal (auth-session §2). */
  dummyVerify(plain: string): Promise<void>;
}

/** mustChangePassword: selama true, API hanya mengizinkan change-password/me/logout (auth-session §2). */
export type AccessClaims = {
  sub: string;
  roles: string[];
  mustChangePassword: boolean;
};

export interface TokenService {
  signAccess(claims: AccessClaims): Promise<{ token: string; expiresAt: Date }>;
  verifyAccess(token: string): Promise<(AccessClaims & { jti: string }) | null>;
  newRefreshToken(): { raw: string; hash: string };
  hashRefresh(raw: string): string;
}
