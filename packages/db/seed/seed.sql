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
  ('outbound',  'Outbound',       NULL, NULL, 'box',      3),
  ('internal',  'Internal',       NULL, NULL, 'box',      4),
  ('inventory', 'Inventory',      NULL, NULL, 'box',      5),
  ('master',    'Master Data',    NULL, NULL, 'database', 6),
  ('admin',     'Administration', NULL, NULL, 'shield',   9)
ON CONFLICT (code) DO NOTHING;

INSERT INTO menu (code, name, route, parent_id, sort_order)
SELECT c.code, c.name, c.route, p.id, c.sort_order
FROM (VALUES
  ('sample_items',        'Sample Items', '/sample/items',        'sample',    1),
  ('inbound_receipts',    'Receipts',     '/inbound/receipts',    'inbound',   1),
  ('inbound_putaway',     'Putaway',      '/inbound/putaway',     'inbound',   2),
  ('outbound_picking',    'Picking',      '/outbound/picking',    'outbound',  1),
  ('outbound_deliveries', 'Deliveries',   '/outbound/deliveries', 'outbound',  2),
  ('internal_transfers',  'Transfers',    '/internal/transfers',  'internal',  1),
  ('inventory_stock',     'Stock on Hand','/inventory/stock',     'inventory', 1),
  ('master_products',     'Products',     '/master/products',     'master',    1),
  ('master_uom',          'Units of Measure', '/master/uom',      'master',    2),
  ('master_sites',        'Sites & Warehouses', '/master/sites',  'master',    3),
  ('master_locations',    'Locations',    '/master/locations',    'master',    4),
  ('admin_users',         'Users',        '/admin/users',         'admin',     1)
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
    ('outbound', 'ADMIN',         true, true,  true,  true),
    ('outbound', 'SUPERVISOR',    true, true,  true,  true),
    ('outbound', 'OPERATOR',      true, true,  true,  false),
    ('outbound', 'INV_CONTROLLER',true, true,  true,  true),
    ('internal', 'ADMIN',         true, true,  true,  true),
    ('internal', 'SUPERVISOR',    true, true,  true,  true),
    ('internal', 'OPERATOR',      true, true,  true,  false),
    ('internal', 'INV_CONTROLLER',true, true,  true,  true),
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
-- 9. PARTNER + OPERATION TYPE (inbound + outbound)
-- =============================================================
INSERT INTO partner (code, name, type) VALUES
  ('SUP-TEST', 'Test Supplier', 'SUPPLIER'),
  ('CUST-TEST', 'Test Customer', 'CUSTOMER')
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

INSERT INTO operation_type (
  code, name, direction, require_approval, require_reason,
  allowed_from_status, to_status,
  default_src_location_id, default_dest_location_id,
  menu_code, confirm_menu_code
)
SELECT
  'OUT_DELIVERY',
  'Customer Delivery',
  'OUTGOING',
  false,
  false,
  '{AVAILABLE}'::quant_status[],
  NULL,
  NULL,
  (SELECT id FROM location WHERE code = 'VIRT-CUSTOMER' AND warehouse_id IS NULL),
  'outbound_picking',
  'outbound_deliveries'
WHERE NOT EXISTS (SELECT 1 FROM operation_type WHERE code = 'OUT_DELIVERY');

INSERT INTO operation_type (
  code, name, direction, require_approval, require_reason,
  allowed_from_status, to_status,
  default_src_location_id, default_dest_location_id,
  menu_code, confirm_menu_code
)
SELECT
  'INT_TRANSFER',
  'Bin-to-Bin Transfer',
  'INTERNAL',
  false,
  false,
  '{AVAILABLE,QUARANTINE,DAMAGED}'::quant_status[],
  NULL,
  NULL,
  NULL,
  'internal_transfers',
  NULL
WHERE NOT EXISTS (SELECT 1 FROM operation_type WHERE code = 'INT_TRANSFER');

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

-- =============================================================
-- 11. MOCKUP TRANSAKSI UJI — masing-masing 2 (inbound / outbound / transfer)
-- Stok demo di bin agar outbound & transfer bisa langsung diuji.
-- Ref_no & LPN berawalan MOCK- agar idempoten (WHERE NOT EXISTS).
-- =============================================================

-- 11a. HU + quant demo (stok on-hand)
INSERT INTO handling_unit (code, hu_type, product_id, location_id, status)
SELECT v.code, 'PALLET'::hu_type, p.id, l.id, 'INTACT'::hu_status
FROM (VALUES
  ('MOCK-LPN-BOLT-A', 'TEST-BOLT-M8', 'A-01-01-01'),
  ('MOCK-LPN-BOLT-B', 'TEST-BOLT-M8', 'A-01-01-02'),
  ('MOCK-LPN-OIL-A',  'TEST-OIL-1L',  'A-01-01-01'),
  ('MOCK-LPN-BOX-A',  'TEST-BOX-24',  'A-01-01-01')
) AS v(code, barcode, loc_code)
JOIN product p ON p.barcode = v.barcode
JOIN warehouse w ON w.code = 'WH1'
JOIN location l ON l.warehouse_id = w.id AND l.code = v.loc_code
WHERE NOT EXISTS (SELECT 1 FROM handling_unit h WHERE h.code = v.code);

INSERT INTO quant (product_id, location_id, hu_id, qty, status)
SELECT p.id, l.id, h.id, v.qty, 'AVAILABLE'::quant_status
FROM (VALUES
  ('MOCK-LPN-BOLT-A', 'TEST-BOLT-M8', 'A-01-01-01', 100),
  ('MOCK-LPN-BOLT-B', 'TEST-BOLT-M8', 'A-01-01-02', 40),
  ('MOCK-LPN-OIL-A',  'TEST-OIL-1L',  'A-01-01-01', 50),
  ('MOCK-LPN-BOX-A',  'TEST-BOX-24',  'A-01-01-01', 24)
) AS v(hu_code, barcode, loc_code, qty)
JOIN product p ON p.barcode = v.barcode
JOIN warehouse w ON w.code = 'WH1'
JOIN location l ON l.warehouse_id = w.id AND l.code = v.loc_code
JOIN handling_unit h ON h.code = v.hu_code
WHERE NOT EXISTS (
  SELECT 1 FROM quant q
  WHERE q.product_id = p.id AND q.location_id = l.id AND q.hu_id = h.id AND q.status = 'AVAILABLE'
);

-- 11b. Inbound — 2 receipt DRAFT (+ baris) siap submit
INSERT INTO operation (
  operation_type_id, ref_no, status, warehouse_id, partner_id, note, created_by
)
SELECT ot.id, v.ref_no, 'DRAFT', w.id, pt.id, v.note, u.id
FROM (VALUES
  ('MOCK-RCV-0001', 'Mock receipt #1 — Bolt', 'SUP-TEST'),
  ('MOCK-RCV-0002', 'Mock receipt #2 — Oil',  'SUP-TEST')
) AS v(ref_no, note, partner_code)
JOIN operation_type ot ON ot.code = 'RCV_SUPPLIER'
JOIN warehouse w ON w.code = 'WH1'
JOIN partner pt ON pt.code = v.partner_code
JOIN app_user u ON u.username = 'admin'
WHERE NOT EXISTS (SELECT 1 FROM operation o WHERE o.ref_no = v.ref_no);

INSERT INTO operation_line (operation_id, product_id, qty, uom_id, qty_base, status)
SELECT o.id, p.id, v.qty, p.uom_id, v.qty, 'PENDING'
FROM (VALUES
  ('MOCK-RCV-0001', 'TEST-BOLT-M8', 20),
  ('MOCK-RCV-0002', 'TEST-OIL-1L',  12)
) AS v(ref_no, barcode, qty)
JOIN operation o ON o.ref_no = v.ref_no
JOIN product p ON p.barcode = v.barcode
WHERE NOT EXISTS (
  SELECT 1 FROM operation_line ol WHERE ol.operation_id = o.id AND ol.product_id = p.id
);

-- 11c. Outbound — 2 delivery: 1 DRAFT (picking), 1 READY (deliveries)
INSERT INTO operation (
  operation_type_id, ref_no, status, warehouse_id, partner_id, note,
  created_by, submitted_at, started_at
)
SELECT
  ot.id, v.ref_no, v.status::operation_status, w.id, pt.id, v.note, u.id,
  CASE WHEN v.status = 'READY' THEN now() ELSE NULL END,
  CASE WHEN v.status = 'READY' THEN now() ELSE NULL END
FROM (VALUES
  ('MOCK-DLV-0001', 'DRAFT', 'Mock delivery #1 — allocate dulu', 'CUST-TEST'),
  ('MOCK-DLV-0002', 'READY', 'Mock delivery #2 — siap confirm',  'CUST-TEST')
) AS v(ref_no, status, note, partner_code)
JOIN operation_type ot ON ot.code = 'OUT_DELIVERY'
JOIN warehouse w ON w.code = 'WH1'
JOIN partner pt ON pt.code = v.partner_code
JOIN app_user u ON u.username = 'admin'
WHERE NOT EXISTS (SELECT 1 FROM operation o WHERE o.ref_no = v.ref_no);

INSERT INTO operation_line (
  operation_id, product_id, qty, uom_id, qty_base, from_location_id, status
)
SELECT
  o.id, p.id, v.qty, p.uom_id, v.qty,
  CASE WHEN v.from_bin IS NULL THEN NULL ELSE l.id END,
  'PENDING'
FROM (VALUES
  ('MOCK-DLV-0001', 'TEST-BOLT-M8', 10, NULL::text),
  ('MOCK-DLV-0002', 'TEST-BOLT-M8',  5, 'A-01-01-01')
) AS v(ref_no, barcode, qty, from_bin)
JOIN operation o ON o.ref_no = v.ref_no
JOIN product p ON p.barcode = v.barcode
LEFT JOIN warehouse w ON w.code = 'WH1'
LEFT JOIN location l ON l.warehouse_id = w.id AND l.code = v.from_bin
WHERE NOT EXISTS (
  SELECT 1 FROM operation_line ol WHERE ol.operation_id = o.id AND ol.product_id = p.id
);

-- 11d. Internal transfer — 2 DRAFT (satu sudah from+to, siap confirm)
INSERT INTO operation (
  operation_type_id, ref_no, status, warehouse_id, note, created_by
)
SELECT ot.id, v.ref_no, 'DRAFT', w.id, v.note, u.id
FROM (VALUES
  ('MOCK-TRF-0001', 'Mock transfer #1 — set from/to dulu'),
  ('MOCK-TRF-0002', 'Mock transfer #2 — siap confirm')
) AS v(ref_no, note)
JOIN operation_type ot ON ot.code = 'INT_TRANSFER'
JOIN warehouse w ON w.code = 'WH1'
JOIN app_user u ON u.username = 'admin'
WHERE NOT EXISTS (SELECT 1 FROM operation o WHERE o.ref_no = v.ref_no);

INSERT INTO operation_line (
  operation_id, product_id, qty, uom_id, qty_base,
  from_location_id, to_location_id, status
)
SELECT
  o.id, p.id, v.qty, p.uom_id, v.qty,
  fl.id, tl.id, 'PENDING'
FROM (VALUES
  ('MOCK-TRF-0001', 'TEST-OIL-1L', 5, NULL::text,     NULL::text),
  ('MOCK-TRF-0002', 'TEST-BOX-24', 8, 'A-01-01-01',   'A-01-01-02')
) AS v(ref_no, barcode, qty, from_bin, to_bin)
JOIN operation o ON o.ref_no = v.ref_no
JOIN product p ON p.barcode = v.barcode
JOIN warehouse w ON w.code = 'WH1'
LEFT JOIN location fl ON fl.warehouse_id = w.id AND fl.code = v.from_bin
LEFT JOIN location tl ON tl.warehouse_id = w.id AND tl.code = v.to_bin
WHERE NOT EXISTS (
  SELECT 1 FROM operation_line ol WHERE ol.operation_id = o.id AND ol.product_id = p.id
);

COMMIT;

-- =============================================================
-- CATATAN:
-- - Ganti password admin & staff segera (dipaksa saat login pertama).
-- - Di produksi, nonaktifkan/hapus user `staff` bila tidak dipakai (halaman Users → Nonaktifkan).
-- - Seed ini idempoten: aman dijalankan ulang (ON CONFLICT DO NOTHING).
-- - Mockup: MOCK-RCV-0001/2 (inbound DRAFT), MOCK-DLV-0001 (picking DRAFT) + MOCK-DLV-0002
--   (deliveries READY), MOCK-TRF-0001/2 (transfer DRAFT). Stok demo di A-01-01-01/02.
-- =============================================================
