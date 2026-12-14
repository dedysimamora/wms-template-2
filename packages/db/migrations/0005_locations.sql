-- =============================================================
-- WMS v2 — migrasi 0005_locations
-- Target: PostgreSQL 14+ · forward-only (0001–0004 beku)
-- Isi: location (bin/zona) + lokasi sistem global — fondasi inbound/putaway.
-- =============================================================

CREATE TYPE location_type AS ENUM (
    'STOCK', 'STAGING', 'DOCK', 'QUARANTINE', 'SCRAP',
    'PRODUCTION', 'IN_TRANSIT', 'VIRTUAL_SUPPLIER', 'VIRTUAL_CUSTOMER',
    'VIRTUAL_TRANSFORM', 'INVENTORY_ADJUST'
);

CREATE TABLE location (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id UUID REFERENCES warehouse(id) ON DELETE RESTRICT,
    code         VARCHAR(60) NOT NULL,
    parent_id    UUID REFERENCES location(id) ON DELETE RESTRICT,
    type         location_type NOT NULL DEFAULT 'STOCK',
    is_system    BOOLEAN NOT NULL DEFAULT FALSE,
    is_usable    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ( (is_system AND warehouse_id IS NULL) OR (NOT is_system AND warehouse_id IS NOT NULL) )
);

CREATE UNIQUE INDEX uq_location_wh_code  ON location(warehouse_id, code) WHERE warehouse_id IS NOT NULL;
CREATE UNIQUE INDEX uq_location_sys_code ON location(code)               WHERE warehouse_id IS NULL;
CREATE INDEX idx_location_warehouse ON location(warehouse_id);
CREATE INDEX idx_location_parent    ON location(parent_id);
CREATE INDEX idx_location_type      ON location(type);

INSERT INTO schema_migration(version, description) VALUES ('0005', 'master: location (bin) + lokasi sistem');
