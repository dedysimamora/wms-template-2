-- =============================================================
-- WMS v2 — migrasi 0006_inbound_ops
-- Target: PostgreSQL 14+ · forward-only (0001–0005 beku)
-- Isi: fondasi inbound — partner, operation(+type/line), HU, quant, ledger, doc_counter.
-- Slice: Receipt manual → submit LPN → putaway bin → confirm (tanpa PO/ERP dulu).
-- =============================================================

CREATE OR REPLACE FUNCTION bump_version()
RETURNS TRIGGER AS $$
BEGIN
  NEW.version = OLD.version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TYPE partner_type AS ENUM ('CUSTOMER', 'SUPPLIER');
CREATE TYPE op_direction AS ENUM ('INCOMING', 'INTERNAL', 'OUTGOING');
CREATE TYPE operation_status AS ENUM ('DRAFT', 'READY', 'IN_PROGRESS', 'DONE', 'CANCELLED');
CREATE TYPE op_line_status AS ENUM ('PENDING', 'DONE', 'CANCELLED');
CREATE TYPE hu_type AS ENUM ('PALLET', 'CARTON');
CREATE TYPE hu_status AS ENUM ('PENDING', 'INTACT', 'BROKEN', 'SHIPPED', 'EMPTY', 'VOID');
CREATE TYPE quant_status AS ENUM ('AVAILABLE', 'RESERVED', 'QUARANTINE', 'DAMAGED');

-- Counter ref_no / LPN per tahun (UTC year)
CREATE TABLE doc_counter (
    scope      VARCHAR(40) NOT NULL,
    year       INTEGER NOT NULL,
    last_value BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (scope, year)
);

CREATE TABLE partner (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code       VARCHAR(40) NOT NULL UNIQUE,
    name       VARCHAR(200) NOT NULL,
    type       partner_type NOT NULL,
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE batch (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    batch_no    VARCHAR(60) NOT NULL,
    mfg_date    DATE,
    expiry_date DATE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (product_id, batch_no)
);
CREATE INDEX idx_batch_product ON batch(product_id);

CREATE TABLE handling_unit (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code         VARCHAR(60) NOT NULL UNIQUE,
    hu_type      hu_type NOT NULL,
    parent_hu_id UUID REFERENCES handling_unit(id) ON DELETE RESTRICT,
    product_id   UUID REFERENCES product(id) ON DELETE RESTRICT,
    batch_id     UUID REFERENCES batch(id) ON DELETE RESTRICT,
    location_id  UUID REFERENCES location(id) ON DELETE RESTRICT,
    status       hu_status NOT NULL DEFAULT 'PENDING',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_hu_updated BEFORE UPDATE ON handling_unit
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX idx_hu_location ON handling_unit(location_id);
CREATE INDEX idx_hu_status ON handling_unit(status);

CREATE TABLE operation_type (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                     VARCHAR(50) NOT NULL UNIQUE,
    name                     VARCHAR(120) NOT NULL,
    direction                op_direction NOT NULL,
    default_src_location_id  UUID REFERENCES location(id) ON DELETE RESTRICT,
    default_dest_location_id UUID REFERENCES location(id) ON DELETE RESTRICT,
    require_approval         BOOLEAN NOT NULL DEFAULT FALSE,
    require_reason           BOOLEAN NOT NULL DEFAULT FALSE,
    allowed_from_status      quant_status[] NOT NULL DEFAULT '{AVAILABLE}',
    to_status                quant_status,
    menu_code                VARCHAR(60) NOT NULL REFERENCES menu(code) ON DELETE RESTRICT,
    confirm_menu_code        VARCHAR(60) REFERENCES menu(code) ON DELETE RESTRICT,
    approve_menu_code        VARCHAR(60) REFERENCES menu(code) ON DELETE RESTRICT,
    is_active                BOOLEAN NOT NULL DEFAULT TRUE,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (NOT require_approval OR approve_menu_code IS NOT NULL)
);

CREATE TABLE operation (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_type_id   UUID NOT NULL REFERENCES operation_type(id) ON DELETE RESTRICT,
    ref_no              VARCHAR(60) NOT NULL UNIQUE,
    status              operation_status NOT NULL DEFAULT 'DRAFT',
    warehouse_id        UUID NOT NULL REFERENCES warehouse(id) ON DELETE RESTRICT,
    partner_id          UUID REFERENCES partner(id) ON DELETE RESTRICT,
    note                TEXT,
    created_by          UUID REFERENCES app_user(id) ON DELETE RESTRICT,
    started_at          TIMESTAMPTZ,
    submitted_at        TIMESTAMPTZ,
    confirmed_at        TIMESTAMPTZ,
    cancelled_at        TIMESTAMPTZ,
    cancelled_by        UUID REFERENCES app_user(id) ON DELETE RESTRICT,
    version             INTEGER NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_operation_updated BEFORE UPDATE ON operation
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_operation_version BEFORE UPDATE ON operation
    FOR EACH ROW EXECUTE FUNCTION bump_version();
CREATE INDEX idx_operation_type ON operation(operation_type_id);
CREATE INDEX idx_operation_status ON operation(status);
CREATE INDEX idx_operation_warehouse ON operation(warehouse_id);

CREATE TABLE operation_line (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_id     UUID NOT NULL REFERENCES operation(id) ON DELETE CASCADE,
    product_id       UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    batch_id         UUID REFERENCES batch(id) ON DELETE RESTRICT,
    hu_id            UUID REFERENCES handling_unit(id) ON DELETE RESTRICT,
    qty              NUMERIC(18,4) NOT NULL,
    uom_id           UUID NOT NULL REFERENCES uom(id) ON DELETE RESTRICT,
    qty_base         NUMERIC(18,4) NOT NULL,
    qty_done_base    NUMERIC(18,4) NOT NULL DEFAULT 0,
    from_location_id UUID REFERENCES location(id) ON DELETE RESTRICT,
    to_location_id   UUID REFERENCES location(id) ON DELETE RESTRICT,
    status           op_line_status NOT NULL DEFAULT 'PENDING',
    CHECK (qty > 0),
    CHECK (qty_base > 0),
    CHECK (qty_done_base >= 0 AND qty_done_base <= qty_base)
);
CREATE INDEX idx_opline_operation ON operation_line(operation_id);
CREATE INDEX idx_opline_product ON operation_line(product_id);

CREATE TABLE quant (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    location_id UUID NOT NULL REFERENCES location(id) ON DELETE RESTRICT,
    batch_id    UUID REFERENCES batch(id) ON DELETE RESTRICT,
    hu_id       UUID REFERENCES handling_unit(id) ON DELETE RESTRICT,
    qty         NUMERIC(18,4) NOT NULL,
    status      quant_status NOT NULL DEFAULT 'AVAILABLE',
    version     INTEGER NOT NULL DEFAULT 0,
    CHECK (qty > 0)
);
CREATE UNIQUE INDEX uq_quant_combo ON quant (
    product_id, location_id, status,
    COALESCE(batch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(hu_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
CREATE INDEX idx_quant_location ON quant(location_id);
CREATE INDEX idx_quant_product ON quant(product_id);

CREATE TABLE stock_move (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_id     UUID NOT NULL REFERENCES operation(id) ON DELETE RESTRICT,
    product_id       UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    batch_id         UUID REFERENCES batch(id) ON DELETE RESTRICT,
    hu_id            UUID REFERENCES handling_unit(id) ON DELETE RESTRICT,
    from_location_id UUID NOT NULL REFERENCES location(id) ON DELETE RESTRICT,
    to_location_id   UUID NOT NULL REFERENCES location(id) ON DELETE RESTRICT,
    from_status      quant_status,
    to_status        quant_status NOT NULL,
    qty              NUMERIC(18,4) NOT NULL,
    uom_id           UUID NOT NULL REFERENCES uom(id) ON DELETE RESTRICT,
    user_id          UUID REFERENCES app_user(id) ON DELETE RESTRICT,
    moved_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (qty > 0)
);
CREATE INDEX idx_stock_move_operation ON stock_move(operation_id);
CREATE INDEX idx_stock_move_product ON stock_move(product_id);

INSERT INTO schema_migration(version, description)
VALUES ('0006', 'inbound: operation, HU, quant, ledger, partner, batch');
