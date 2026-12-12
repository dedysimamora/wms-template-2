-- =============================================================
-- WMS v2 — migrasi 0004_sites_warehouses
-- Target: PostgreSQL 14+ · forward-only (0001–0003 beku)
-- Isi: site (pabrik) + warehouse (gudang) — fondasi sebelum location & inbound.
-- =============================================================

CREATE TABLE site (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code       VARCHAR(30) NOT NULL UNIQUE,
    name       VARCHAR(120) NOT NULL,
    address    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE warehouse (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id    UUID NOT NULL REFERENCES site(id) ON DELETE RESTRICT,
    code       VARCHAR(30) NOT NULL UNIQUE,
    name       VARCHAR(120) NOT NULL,
    -- Zona waktu IANA gudang (expiry, ref_no, tampilan lokal). DB/API tetap UTC.
    timezone   VARCHAR(40) NOT NULL DEFAULT 'Asia/Jakarta',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_warehouse_site ON warehouse(site_id);

INSERT INTO schema_migration(version, description) VALUES ('0004', 'master: site & warehouse');
