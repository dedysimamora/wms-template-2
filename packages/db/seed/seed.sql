-- =============================================================
-- WMS v2 BOILERPLATE — DATA SEED (instalasi awal)
-- Target: PostgreSQL 14+ · dijalankan SETELAH migrasi (pnpm db:migrate)
-- Idempoten: ON CONFLICT ... DO NOTHING → aman dijalankan ulang.
-- Referensi antar-baris memakai lookup by code/key (bukan UUID hardcode).
-- =============================================================

BEGIN;

-- =============================================================
-- 1. FEATURE FLAG & KEBIJAKAN (app_setting)
-- `enable_*` (boolean) dikirim ke FE lewat /auth/me → flags. Menu yang terikat flag
-- (lihat MENU_FLAGS di packages/application/src/use-cases/authorize.ts) hilang saat flag mati.
-- =============================================================
INSERT INTO app_setting (key, value, data_type, description) VALUES
  ('enable_sample_items',       'true', 'boolean', 'Contoh feature flag: tampilkan menu Sample Items'),
  ('enable_multi_site',         'true', 'boolean', 'Tampilkan menu Sites & Warehouses (multi pabrik/gudang)'),
  ('enable_lpn',                'true', 'boolean', 'Generate LPN saat submit receipt'),
  ('login_max_failed_attempts', '5',    'integer', 'Ambang gagal login sebelum akun terkunci'),
  ('lockout_minutes',           '15',   'integer', 'Durasi kunci akun setelah gagal login berturut (menit)')
ON CONFLICT (key) DO NOTHING;

-- =============================================================
-- 2. MENU (induk dulu, lalu submenu)
-- Konvensi kode = route tanpa '/' awal, '/' dan '-' → '_'. Kode induk = kode "module".
-- Tambah halaman baru = tambah baris di sini + di katalog FE (apps/web/src/config/app.config.ts).
-- =============================================================
INSERT INTO menu (code, name, route, parent_id, icon, sort_order) VALUES
  ('sample',    'Sample',         NULL, NULL, 'box',      1),
  ('inbound',   'Inbound',        NULL, NULL, 'box',      2),
  ('inventory', 'Inventory',      NULL, NULL, 'box',      5),
  ('master',    'Master Data',    NULL, NULL, 'database', 6),
  ('admin',     'Administration', NULL, NULL, 'shield',   9)
ON CONFLICT (code) DO NOTHING;

INSERT INTO menu (code, name, route, parent_id, sort_order)
SELECT c.code, c.name, c.route, p.id, c.sort_order
FROM (VALUES
  ('sample_items',     'Sample Items', '/sample/items',     'sample',    1),
  ('inbound_receipts', 'Receipts',     '/inbound/receipts', 'inbound',   1),
  ('inbound_putaway',  'Putaway',      '/inbound/putaway',  'inbound',   2),
  ('inventory_stock',  'Stock on Hand','/inventory/stock',  'inventory', 1),
  ('master_products',  'Products',     '/master/products',  'master',    1),
  ('master_uom',       'Units of Measure', '/master/uom',   'master',    2),
  ('master_sites',     'Sites & Warehouses', '/master/sites', 'master',  3),
  ('master_locations', 'Locations',    '/master/locations', 'master',    4),
  ('admin_users',      'Users',        '/admin/users',      'admin',     1)
) AS c(code, name, route, parent_code, sort_order)
JOIN menu p ON p.code = c.parent_code
ON CONFLICT (code) DO NOTHING;

-- =============================================================
-- 3. ROLE
-- ADMIN setara SUPER_ADMIN di spesifikasi. SUPERVISOR/OPERATOR/INV_CONTROLLER/AUDITOR = role
-- baseline spesifikasi (docs/spesifikasi-wms-baseline.md); haknya ditambah seiring modul ditulis ulang.
-- =============================================================
INSERT INTO role (code, name, description) VALUES
  ('ADMIN',          'Administrator',        'Akses penuh seluruh menu, termasuk kelola user'),
  ('STAFF',          'Staff',                'Pengguna biasa: Sample Items tanpa hak hapus; tanpa akses Master Data & Administration'),
  ('SUPERVISOR',     'Supervisor',           'Jalankan & pantau operasi; Master Data lihat saja'),
  ('OPERATOR',       'Operator',             'Pengguna handheld: eksekusi operasi; tanpa akses Master Data'),
  ('INV_CONTROLLER', 'Inventory Controller', 'Kelola master data & penyesuaian stok'),
  ('AUDITOR',        'Auditor',              'Read-only untuk audit/compliance')
ON CONFLICT (code) DO NOTHING;

-- =============================================================
-- 4. MATRIKS RBAC (role_menu_access)
-- Dua lapis:
--   (a) OVERRIDE per-submenu — di-insert DULU sehingga menang; baris all-false = deny eksplisit.
--   (b) GRANT per-modul — di-expand ke menu induk + semua submenu yang belum punya baris.
-- deny-by-default: tanpa baris = tanpa akses (STAFF tak punya baris admin_* → tak bisa buka Users).
-- =============================================================
WITH override_matrix(menu_code, role_code, v, c, e, d) AS (
  VALUES
    -- STAFF: lihat/tambah/ubah, TANPA hapus
    ('sample_items', 'STAFF', true, true, true, false)
),
module_matrix(module_code, role_code, v, c, e, d) AS (
  VALUES
    ('sample', 'ADMIN',          true, true,  true,  true),
    ('inbound', 'ADMIN',         true, true,  true,  true),
    ('inbound', 'SUPERVISOR',    true, true,  true,  true),
    ('inbound', 'OPERATOR',      true, true,  true,  false),
    ('inbound', 'INV_CONTROLLER',true, true,  true,  true),
    ('inventory', 'ADMIN',       true, true,  true,  true),
    ('inventory', 'SUPERVISOR',  true, false, false, false),
    ('inventory', 'OPERATOR',    true, false, false, false),
    ('inventory', 'INV_CONTROLLER', true, true, true, true),
    ('inventory', 'AUDITOR',     true, false, false, false),
    -- Master Data (= wms-template): kelola oleh Admin & Inventory Controller; Supervisor & Auditor lihat saja;
    -- Operator & Staff tanpa baris → tanpa akses (deny-by-default).
    ('master', 'ADMIN',          true, true,  true,  true),
    ('master', 'INV_CONTROLLER', true, true,  true,  true),
    ('master', 'SUPERVISOR',     true, false, false, false),
    ('master', 'AUDITOR',        true, false, false, false),
    ('admin',  'ADMIN',          true, true,  true,  true)
),
ins_override AS (
  INSERT INTO role_menu_access (role_id, menu_id, can_view, can_create, can_edit, can_delete)
  SELECT r.id, m.id, o.v, o.c, o.e, o.d
  FROM override_matrix o
  JOIN role r ON r.code = o.role_code
  JOIN menu m ON m.code = o.menu_code
  ON CONFLICT (role_id, menu_id) DO NOTHING
  RETURNING role_id, menu_id
),
menu_module AS (
  SELECT m.id AS menu_id, m.code AS menu_code, COALESCE(p.code, m.code) AS module_code
  FROM menu m
  LEFT JOIN menu p ON m.parent_id = p.id
)
INSERT INTO role_menu_access (role_id, menu_id, can_view, can_create, can_edit, can_delete)
SELECT r.id, mm.menu_id, g.v, g.c, g.e, g.d
FROM module_matrix g
JOIN role r         ON r.code = g.role_code
JOIN menu_module mm ON mm.module_code = g.module_code
WHERE NOT EXISTS (                         -- override menang (CTE data-modifying tak terlihat oleh SELECT lain)
  SELECT 1 FROM override_matrix o
  WHERE o.menu_code = mm.menu_code AND o.role_code = g.role_code
)
ON CONFLICT (role_id, menu_id) DO NOTHING;

-- =============================================================
-- 5. USER AWAL
-- Password awal keduanya: ChangeMe123!  (bcrypt cost 12) — WAJIB diganti saat login pertama
-- (must_change_password default TRUE). Hash bcrypt di-upgrade ke argon2id saat login sukses.
-- =============================================================
INSERT INTO app_user (username, email, password_hash, full_name, status) VALUES
  ('admin', 'admin@example.com', '$2b$12$FqcKMwZa.BNxSfDTihLuqeHNjv94uyaz9JIZD85RBb0lnZ24URwQu', 'System Administrator', 'ACTIVE'),
  ('staff', 'staff@example.com', '$2b$12$FqcKMwZa.BNxSfDTihLuqeHNjv94uyaz9JIZD85RBb0lnZ24URwQu', 'Staff Demo',           'ACTIVE')
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_role (user_id, role_id)
SELECT u.id, r.id
FROM (VALUES ('admin', 'ADMIN'), ('staff', 'STAFF')) AS x(username, role_code)
JOIN app_user u ON u.username = x.username
JOIN role r     ON r.code = x.role_code
ON CONFLICT (user_id, role_id) DO NOTHING;

-- =============================================================
-- 6. MASTER UOM (kategori + satuan + rasio ke referensi, pola Odoo)
-- ratio_to_ref = berapa unit referensi = 1 satuan ini. Konversi hanya dalam 1 kategori.
-- BOX/PACK default ratio 1 (satuan hitung) — ubah di Master UOM bila isi kemasan tetap.
-- =============================================================
INSERT INTO uom_category (code, name) VALUES
  ('UNIT',   'Unit'),
  ('WEIGHT', 'Weight'),
  ('VOLUME', 'Volume'),
  ('LENGTH', 'Length')
ON CONFLICT (code) DO NOTHING;

INSERT INTO uom (code, name, category_id, ratio_to_ref, is_reference)
SELECT v.code, v.name, c.id, v.ratio, v.is_ref
FROM (VALUES
  ('PCS',  'Pieces',    'UNIT',   1::numeric,      true),
  ('BOX',  'Box',       'UNIT',   1::numeric,      false),
  ('PACK', 'Pack',      'UNIT',   1::numeric,      false),
  ('KG',   'Kilogram',  'WEIGHT', 1::numeric,      true),
  ('G',    'Gram',      'WEIGHT', 0.001::numeric,  false),
  ('L',    'Liter',     'VOLUME', 1::numeric,      true),
  ('ML',   'Mililiter', 'VOLUME', 0.001::numeric,  false),
  ('M',    'Meter',     'LENGTH', 1::numeric,      true)
) AS v(code, name, cat, ratio, is_ref)
JOIN uom_category c ON c.code = v.cat
ON CONFLICT (code) DO NOTHING;

-- =============================================================
-- 7. SITE & WAREHOUSE (satu pabrik + satu gudang default)
-- =============================================================
INSERT INTO site (code, name, address) VALUES
  ('MAIN', 'Main Site', 'Default plant')
ON CONFLICT (code) DO NOTHING;

INSERT INTO warehouse (site_id, code, name, timezone)
SELECT s.id, 'WH1', 'Main Warehouse', 'Asia/Jakarta'
FROM site s
WHERE s.code = 'MAIN'
ON CONFLICT (code) DO NOTHING;

-- =============================================================
-- 8. LOCATION — sistem global + bin operasional default WH1
-- =============================================================
INSERT INTO location (warehouse_id, code, type, is_system, is_usable)
VALUES
  (NULL, 'VIRT-SUPPLIER',  'VIRTUAL_SUPPLIER',  true, true),
  (NULL, 'VIRT-CUSTOMER',  'VIRTUAL_CUSTOMER',  true, true),
  (NULL, 'SCRAP',          'SCRAP',             true, true),
  (NULL, 'PRODUCTION',     'PRODUCTION',        true, true),
  (NULL, 'IN-TRANSIT',     'IN_TRANSIT',        true, true),
  (NULL, 'VIRT-TRANSFORM', 'VIRTUAL_TRANSFORM', true, true),
  (NULL, 'INV-ADJUST',     'INVENTORY_ADJUST',  true, true)
ON CONFLICT (code) WHERE warehouse_id IS NULL DO NOTHING;

INSERT INTO location (warehouse_id, code, type, is_usable)
SELECT w.id, v.code, v.type::location_type, true
FROM warehouse w
CROSS JOIN (VALUES
  ('DOCK-01',    'DOCK'),
  ('STAGE-01',   'STAGING'),
  ('QA-01',      'QUARANTINE'),
  ('A-01-01-01', 'STOCK'),
  ('A-01-01-02', 'STOCK')
) AS v(code, type)
WHERE w.code = 'WH1'
ON CONFLICT (warehouse_id, code) WHERE warehouse_id IS NOT NULL DO NOTHING;

-- =============================================================
-- 9. PARTNER + OPERATION TYPE (inbound)
-- =============================================================
INSERT INTO partner (code, name, type) VALUES
  ('SUP-TEST', 'Test Supplier', 'SUPPLIER')
ON CONFLICT (code) DO NOTHING;

INSERT INTO operation_type (
  code, name, direction, require_approval, require_reason,
  allowed_from_status, to_status,
  default_src_location_id, default_dest_location_id,
  menu_code, confirm_menu_code
)
SELECT
  'RCV_SUPPLIER',
  'Receipt from Supplier',
  'INCOMING',
  false,
  false,
  '{AVAILABLE}'::quant_status[],
  NULL,
  (SELECT id FROM location WHERE code = 'VIRT-SUPPLIER' AND warehouse_id IS NULL),
  NULL,
  'inbound_receipts',
  'inbound_putaway'
WHERE NOT EXISTS (SELECT 1 FROM operation_type WHERE code = 'RCV_SUPPLIER');

-- =============================================================
-- 10. PRODUK UJI INBOUND (barcode stabil untuk skenario tes)
-- NONE = alur receipt penuh sekarang; BATCH/SERIAL disiapkan untuk tahap berikutnya.
-- =============================================================
INSERT INTO product (name, description, uom_id, traceability, barcode)
SELECT v.name, v.descr, u.id, v.tr::product_traceability, v.barcode
FROM (VALUES
  ('Bolt M8',        'Uji inbound — tanpa trace (NONE)',           'PCS', 'NONE',   'TEST-BOLT-M8'),
  ('Oil 1L',         'Uji inbound — cairan, UOM Liter',            'L',   'NONE',   'TEST-OIL-1L'),
  ('Widget Lot',     'Uji inbound nanti — trace BATCH',            'PCS', 'BATCH',  'TEST-LOT-WIDGET'),
  ('Device SN',      'Uji inbound nanti — trace SERIAL',           'PCS', 'SERIAL', 'TEST-SN-DEVICE'),
  ('Carton Box 24',  'Uji inbound — qty besar tanpa trace',        'PCS', 'NONE',   'TEST-BOX-24')
) AS v(name, descr, uom, tr, barcode)
JOIN uom u ON u.code = v.uom
ON CONFLICT (barcode) DO NOTHING;

COMMIT;

-- =============================================================
-- CATATAN:
-- - Ganti password admin & staff segera (dipaksa saat login pertama).
-- - Di produksi, nonaktifkan/hapus user `staff` bila tidak dipakai (halaman Users → Nonaktifkan).
-- - Seed ini idempoten: aman dijalankan ulang (ON CONFLICT DO NOTHING).
-- =============================================================
