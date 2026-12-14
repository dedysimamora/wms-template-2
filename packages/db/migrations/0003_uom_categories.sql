-- =============================================================
-- WMS v2 — migrasi 0003_uom_categories
-- Target: PostgreSQL 14+ · forward-only (0001–0002 beku)
-- Isi: kategori UOM + rasio ke satuan referensi (pola Odoo), tanpa ubah product.
-- Konversi: qty_ref = qty * ratio_to_ref; qty_tujuan = qty_ref / ratio_tujuan
--   (hanya antar UOM dalam kategori yang sama).
-- =============================================================

CREATE TABLE uom_category (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code       VARCHAR(20) NOT NULL UNIQUE,
    name       VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kategori seed awal (dipakai backfill uom di bawah; seed.sql juga idempoten).
INSERT INTO uom_category (code, name) VALUES
  ('UNIT',   'Unit'),
  ('WEIGHT', 'Weight'),
  ('VOLUME', 'Volume'),
  ('LENGTH', 'Length');

ALTER TABLE uom
  ADD COLUMN category_id   UUID REFERENCES uom_category(id) ON DELETE RESTRICT,
  ADD COLUMN ratio_to_ref  NUMERIC(18,6) NOT NULL DEFAULT 1
    CHECK (ratio_to_ref > 0),
  ADD COLUMN is_reference  BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill UOM yang sudah ada (0002 + seed).
UPDATE uom SET
  category_id  = (SELECT id FROM uom_category WHERE code = 'UNIT'),
  ratio_to_ref = 1,
  is_reference = (code = 'PCS')
WHERE code IN ('PCS', 'BOX', 'PACK');

UPDATE uom SET
  category_id  = (SELECT id FROM uom_category WHERE code = 'WEIGHT'),
  ratio_to_ref = CASE code WHEN 'KG' THEN 1 WHEN 'G' THEN 0.001 ELSE 1 END,
  is_reference = (code = 'KG')
WHERE code IN ('KG', 'G');

UPDATE uom SET
  category_id  = (SELECT id FROM uom_category WHERE code = 'VOLUME'),
  ratio_to_ref = CASE code WHEN 'L' THEN 1 WHEN 'ML' THEN 0.001 ELSE 1 END,
  is_reference = (code = 'L')
WHERE code IN ('L', 'ML');

UPDATE uom SET
  category_id  = (SELECT id FROM uom_category WHERE code = 'LENGTH'),
  ratio_to_ref = 1,
  is_reference = (code = 'M')
WHERE code = 'M';

-- Pastikan semua baris punya kategori (jika ada UOM custom tanpa backfill di atas).
UPDATE uom SET
  category_id  = (SELECT id FROM uom_category WHERE code = 'UNIT'),
  ratio_to_ref = COALESCE(NULLIF(ratio_to_ref, 0), 1),
  is_reference = COALESCE(is_reference, FALSE)
WHERE category_id IS NULL;

ALTER TABLE uom ALTER COLUMN category_id SET NOT NULL;

-- Satu referensi per kategori (ratio referensi wajib 1 — ditegakkan di use-case).
CREATE UNIQUE INDEX uq_uom_one_reference_per_category
  ON uom (category_id) WHERE is_reference;
CREATE INDEX idx_uom_category ON uom (category_id);

INSERT INTO schema_migration(version, description) VALUES ('0003', 'uom categories + ratio_to_ref (Odoo-style convert)');
