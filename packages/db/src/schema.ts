// GENERATED oleh `pnpm --filter @wms/db introspect` dari DB hasil migrasi — JANGAN edit manual.
// Sumber kebenaran objek DB = migrations/*.sql; regenerasi setelah migrasi baru (lihat README §DB).
import { pgTable, foreignKey, unique, uuid, varchar, text, timestamp, boolean, integer, bigint, index, jsonb, inet, pgSequence, pgEnum, numeric, date, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const locationType = pgEnum("location_type", ['STOCK', 'STAGING', 'DOCK', 'QUARANTINE', 'SCRAP', 'PRODUCTION', 'IN_TRANSIT', 'VIRTUAL_SUPPLIER', 'VIRTUAL_CUSTOMER', 'VIRTUAL_TRANSFORM', 'INVENTORY_ADJUST'])
export const productTraceability = pgEnum("product_traceability", ['NONE', 'BATCH', 'SERIAL'])
export const sampleItemStatus = pgEnum("sample_item_status", ['ACTIVE', 'INACTIVE'])
export const userStatus = pgEnum("user_status", ['ACTIVE', 'INACTIVE', 'LOCKED'])
export const partnerType = pgEnum("partner_type", ['CUSTOMER', 'SUPPLIER'])
export const opDirection = pgEnum("op_direction", ['INCOMING', 'INTERNAL', 'OUTGOING'])
export const operationStatus = pgEnum("operation_status", ['DRAFT', 'READY', 'IN_PROGRESS', 'DONE', 'CANCELLED'])
export const opLineStatus = pgEnum("op_line_status", ['PENDING', 'DONE', 'CANCELLED'])
export const huType = pgEnum("hu_type", ['PALLET', 'CARTON'])
export const huStatus = pgEnum("hu_status", ['PENDING', 'INTACT', 'BROKEN', 'SHIPPED', 'EMPTY', 'VOID'])
export const quantStatus = pgEnum("quant_status", ['AVAILABLE', 'RESERVED', 'QUARANTINE', 'DAMAGED'])

export const productCodeSeq = pgSequence("product_code_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })

export const appSetting = pgTable("app_setting", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	key: varchar({ length: 100 }).notNull(),
	value: text(),
	dataType: varchar("data_type", { length: 20 }).default('string').notNull(),
	description: text(),
	updatedBy: uuid("updated_by"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.updatedBy],
			foreignColumns: [appUser.id],
			name: "fk_app_setting_updated_by"
		}).onDelete("restrict"),
	unique("app_setting_key_key").on(table.key),
]);

export const appUser = pgTable("app_user", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	username: varchar({ length: 60 }).notNull(),
	email: varchar({ length: 150 }),
	passwordHash: varchar("password_hash", { length: 255 }).notNull(),
	fullName: varchar("full_name", { length: 150 }),
	status: userStatus().default('ACTIVE').notNull(),
	mustChangePassword: boolean("must_change_password").default(true).notNull(),
	failedLoginCount: integer("failed_login_count").default(0).notNull(),
	lockedUntil: timestamp("locked_until", { withTimezone: true, mode: 'string' }),
	lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("app_user_username_key").on(table.username),
	unique("app_user_email_key").on(table.email),
]);

export const userRole = pgTable("user_role", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	roleId: uuid("role_id").notNull(),
}, (table) => [
	index("idx_user_role_role").using("btree", table.roleId.asc().nullsLast().op("uuid_ops")),
	index("idx_user_role_user").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUser.id],
			name: "user_role_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.roleId],
			foreignColumns: [role.id],
			name: "user_role_role_id_fkey"
		}).onDelete("cascade"),
	unique("user_role_user_id_role_id_key").on(table.userId, table.roleId),
]);

export const role = pgTable("role", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 50 }).notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("role_code_key").on(table.code),
]);

export const menu = pgTable("menu", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 60 }).notNull(),
	name: varchar({ length: 100 }).notNull(),
	route: varchar({ length: 150 }),
	parentId: uuid("parent_id"),
	icon: varchar({ length: 60 }),
	sortOrder: integer("sort_order").default(0).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	index("idx_menu_parent").using("btree", table.parentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "menu_parent_id_fkey"
		}).onDelete("cascade"),
	unique("menu_code_key").on(table.code),
]);

export const roleMenuAccess = pgTable("role_menu_access", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	roleId: uuid("role_id").notNull(),
	menuId: uuid("menu_id").notNull(),
	canView: boolean("can_view").default(false).notNull(),
	canCreate: boolean("can_create").default(false).notNull(),
	canEdit: boolean("can_edit").default(false).notNull(),
	canDelete: boolean("can_delete").default(false).notNull(),
}, (table) => [
	index("idx_rma_menu").using("btree", table.menuId.asc().nullsLast().op("uuid_ops")),
	index("idx_rma_role").using("btree", table.roleId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.roleId],
			foreignColumns: [role.id],
			name: "role_menu_access_role_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.menuId],
			foreignColumns: [menu.id],
			name: "role_menu_access_menu_id_fkey"
		}).onDelete("cascade"),
	unique("role_menu_access_role_id_menu_id_key").on(table.roleId, table.menuId),
]);

export const sampleItem = pgTable("sample_item", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 30 }).notNull(),
	name: varchar({ length: 120 }).notNull(),
	description: text(),
	status: sampleItemStatus().default('ACTIVE').notNull(),
	createdBy: uuid("created_by"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_sample_item_status").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [appUser.id],
			name: "sample_item_created_by_fkey"
		}).onDelete("restrict"),
	unique("sample_item_code_key").on(table.code),
]);

export const auditLog = pgTable("audit_log", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id"),
	entity: varchar({ length: 60 }).notNull(),
	entityId: uuid("entity_id"),
	action: varchar({ length: 40 }).notNull(),
	before: jsonb(),
	after: jsonb(),
	ipAddress: inet("ip_address"),
	at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_audit_at").using("btree", table.at.asc().nullsLast().op("timestamptz_ops"), table.id.asc().nullsLast().op("uuid_ops")),
	index("idx_audit_entity").using("btree", table.entity.asc().nullsLast().op("text_ops"), table.entityId.asc().nullsLast().op("uuid_ops")),
	index("idx_audit_user").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUser.id],
			name: "audit_log_user_id_fkey"
		}).onDelete("restrict"),
]);

export const refreshToken = pgTable("refresh_token", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	tokenHash: varchar("token_hash", { length: 255 }).notNull(),
	familyId: uuid("family_id").notNull(),
	replacedBy: uuid("replaced_by"),
	usedAt: timestamp("used_at", { withTimezone: true, mode: 'string' }),
	revoked: boolean().default(false).notNull(),
	revokedAt: timestamp("revoked_at", { withTimezone: true, mode: 'string' }),
	userAgent: varchar("user_agent", { length: 255 }),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_rt_family").using("btree", table.familyId.asc().nullsLast().op("uuid_ops")),
	index("idx_rt_user").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUser.id],
			name: "refresh_token_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.replacedBy],
			foreignColumns: [table.id],
			name: "refresh_token_replaced_by_fkey"
		}).onDelete("set null"),
	unique("refresh_token_token_hash_key").on(table.tokenHash),
]);

export const site = pgTable("site", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 30 }).notNull(),
	name: varchar({ length: 120 }).notNull(),
	address: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("site_code_key").on(table.code),
]);

export const warehouse = pgTable("warehouse", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	siteId: uuid("site_id").notNull(),
	code: varchar({ length: 30 }).notNull(),
	name: varchar({ length: 120 }).notNull(),
	timezone: varchar({ length: 40 }).default('Asia/Jakarta').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_warehouse_site").using("btree", table.siteId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.siteId],
			foreignColumns: [site.id],
			name: "warehouse_site_id_fkey"
		}).onDelete("restrict"),
	unique("warehouse_code_key").on(table.code),
]);

export const location = pgTable("location", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	warehouseId: uuid("warehouse_id"),
	code: varchar({ length: 60 }).notNull(),
	parentId: uuid("parent_id"),
	type: locationType().default('STOCK').notNull(),
	isSystem: boolean("is_system").default(false).notNull(),
	isUsable: boolean("is_usable").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_location_warehouse").using("btree", table.warehouseId.asc().nullsLast().op("uuid_ops")),
	index("idx_location_parent").using("btree", table.parentId.asc().nullsLast().op("uuid_ops")),
	index("idx_location_type").using("btree", table.type.asc().nullsLast()),
	foreignKey({
			columns: [table.warehouseId],
			foreignColumns: [warehouse.id],
			name: "location_warehouse_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "location_parent_id_fkey"
		}).onDelete("restrict"),
]);

export const uomCategory = pgTable("uom_category", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 20 }).notNull(),
	name: varchar({ length: 60 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("uom_category_code_key").on(table.code),
]);

export const uom = pgTable("uom", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 20 }).notNull(),
	name: varchar({ length: 60 }).notNull(),
	categoryId: uuid("category_id").notNull(),
	ratioToRef: numeric("ratio_to_ref", { precision: 18, scale: 6 }).default('1').notNull(),
	isReference: boolean("is_reference").default(false).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_uom_category").using("btree", table.categoryId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [uomCategory.id],
			name: "uom_category_id_fkey"
		}).onDelete("restrict"),
	unique("uom_code_key").on(table.code),
]);

export const product = pgTable("product", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 30 }).default(sql`next_product_code()`).notNull(), // introspect menulis default(next_product_code()) → bungkus sql``
	name: varchar({ length: 150 }).notNull(),
	description: text(),
	pictureUrl: varchar("picture_url", { length: 500 }),
	uomId: uuid("uom_id").notNull(),
	traceability: productTraceability().default('NONE').notNull(),
	barcode: varchar({ length: 64 }),
	createdBy: uuid("created_by"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_product_uom").using("btree", table.uomId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.uomId],
			foreignColumns: [uom.id],
			name: "product_uom_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [appUser.id],
			name: "product_created_by_fkey"
		}).onDelete("restrict"),
	unique("product_code_key").on(table.code),
	unique("product_barcode_key").on(table.barcode),
]);

export const docCounter = pgTable("doc_counter", {
	scope: varchar({ length: 40 }).notNull(),
	year: integer().notNull(),
	lastValue: bigint("last_value", { mode: 'number' }).default(0).notNull(),
}, (table) => [
	primaryKey({ columns: [table.scope, table.year], name: "doc_counter_pkey" }),
]);

export const partner = pgTable("partner", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 40 }).notNull(),
	name: varchar({ length: 200 }).notNull(),
	type: partnerType().notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("partner_code_key").on(table.code),
]);

export const batch = pgTable("batch", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	productId: uuid("product_id").notNull(),
	batchNo: varchar("batch_no", { length: 60 }).notNull(),
	mfgDate: date("mfg_date"),
	expiryDate: date("expiry_date"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_batch_product").using("btree", table.productId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [product.id],
			name: "batch_product_id_fkey"
		}).onDelete("restrict"),
	unique("batch_product_id_batch_no_key").on(table.productId, table.batchNo),
]);

export const handlingUnit = pgTable("handling_unit", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 60 }).notNull(),
	huType: huType("hu_type").notNull(),
	parentHuId: uuid("parent_hu_id"),
	productId: uuid("product_id"),
	batchId: uuid("batch_id"),
	locationId: uuid("location_id"),
	status: huStatus().default('PENDING').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_hu_location").using("btree", table.locationId.asc().nullsLast().op("uuid_ops")),
	index("idx_hu_status").using("btree", table.status.asc().nullsLast()),
	foreignKey({
			columns: [table.parentHuId],
			foreignColumns: [table.id],
			name: "handling_unit_parent_hu_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [product.id],
			name: "handling_unit_product_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [batch.id],
			name: "handling_unit_batch_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [location.id],
			name: "handling_unit_location_id_fkey"
		}).onDelete("restrict"),
	unique("handling_unit_code_key").on(table.code),
]);

export const operationType = pgTable("operation_type", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 50 }).notNull(),
	name: varchar({ length: 120 }).notNull(),
	direction: opDirection().notNull(),
	defaultSrcLocationId: uuid("default_src_location_id"),
	defaultDestLocationId: uuid("default_dest_location_id"),
	requireApproval: boolean("require_approval").default(false).notNull(),
	requireReason: boolean("require_reason").default(false).notNull(),
	allowedFromStatus: quantStatus("allowed_from_status").array().default(['AVAILABLE']).notNull(),
	toStatus: quantStatus("to_status"),
	menuCode: varchar("menu_code", { length: 60 }).notNull(),
	confirmMenuCode: varchar("confirm_menu_code", { length: 60 }),
	approveMenuCode: varchar("approve_menu_code", { length: 60 }),
	isActive: boolean("is_active").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.defaultSrcLocationId],
			foreignColumns: [location.id],
			name: "operation_type_default_src_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.defaultDestLocationId],
			foreignColumns: [location.id],
			name: "operation_type_default_dest_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.menuCode],
			foreignColumns: [menu.code],
			name: "operation_type_menu_code_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.confirmMenuCode],
			foreignColumns: [menu.code],
			name: "operation_type_confirm_menu_code_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.approveMenuCode],
			foreignColumns: [menu.code],
			name: "operation_type_approve_menu_code_fkey"
		}).onDelete("restrict"),
	unique("operation_type_code_key").on(table.code),
]);

export const operation = pgTable("operation", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	operationTypeId: uuid("operation_type_id").notNull(),
	refNo: varchar("ref_no", { length: 60 }).notNull(),
	status: operationStatus().default('DRAFT').notNull(),
	warehouseId: uuid("warehouse_id").notNull(),
	partnerId: uuid("partner_id"),
	note: text(),
	createdBy: uuid("created_by"),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }),
	submittedAt: timestamp("submitted_at", { withTimezone: true, mode: 'string' }),
	confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: 'string' }),
	cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: 'string' }),
	cancelledBy: uuid("cancelled_by"),
	version: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_operation_type").using("btree", table.operationTypeId.asc().nullsLast().op("uuid_ops")),
	index("idx_operation_status").using("btree", table.status.asc().nullsLast()),
	index("idx_operation_warehouse").using("btree", table.warehouseId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.operationTypeId],
			foreignColumns: [operationType.id],
			name: "operation_operation_type_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.warehouseId],
			foreignColumns: [warehouse.id],
			name: "operation_warehouse_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.partnerId],
			foreignColumns: [partner.id],
			name: "operation_partner_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [appUser.id],
			name: "operation_created_by_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.cancelledBy],
			foreignColumns: [appUser.id],
			name: "operation_cancelled_by_fkey"
		}).onDelete("restrict"),
	unique("operation_ref_no_key").on(table.refNo),
]);

export const operationLine = pgTable("operation_line", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	operationId: uuid("operation_id").notNull(),
	productId: uuid("product_id").notNull(),
	batchId: uuid("batch_id"),
	huId: uuid("hu_id"),
	qty: numeric({ precision: 18, scale: 4 }).notNull(),
	uomId: uuid("uom_id").notNull(),
	qtyBase: numeric("qty_base", { precision: 18, scale: 4 }).notNull(),
	qtyDoneBase: numeric("qty_done_base", { precision: 18, scale: 4 }).default('0').notNull(),
	fromLocationId: uuid("from_location_id"),
	toLocationId: uuid("to_location_id"),
	status: opLineStatus().default('PENDING').notNull(),
}, (table) => [
	index("idx_opline_operation").using("btree", table.operationId.asc().nullsLast().op("uuid_ops")),
	index("idx_opline_product").using("btree", table.productId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.operationId],
			foreignColumns: [operation.id],
			name: "operation_line_operation_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [product.id],
			name: "operation_line_product_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [batch.id],
			name: "operation_line_batch_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.huId],
			foreignColumns: [handlingUnit.id],
			name: "operation_line_hu_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.uomId],
			foreignColumns: [uom.id],
			name: "operation_line_uom_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.fromLocationId],
			foreignColumns: [location.id],
			name: "operation_line_from_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.toLocationId],
			foreignColumns: [location.id],
			name: "operation_line_to_location_id_fkey"
		}).onDelete("restrict"),
]);

export const quant = pgTable("quant", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	productId: uuid("product_id").notNull(),
	locationId: uuid("location_id").notNull(),
	batchId: uuid("batch_id"),
	huId: uuid("hu_id"),
	qty: numeric({ precision: 18, scale: 4 }).notNull(),
	status: quantStatus().default('AVAILABLE').notNull(),
	version: integer().default(0).notNull(),
}, (table) => [
	index("idx_quant_location").using("btree", table.locationId.asc().nullsLast().op("uuid_ops")),
	index("idx_quant_product").using("btree", table.productId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [product.id],
			name: "quant_product_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [location.id],
			name: "quant_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [batch.id],
			name: "quant_batch_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.huId],
			foreignColumns: [handlingUnit.id],
			name: "quant_hu_id_fkey"
		}).onDelete("restrict"),
]);

export const stockMove = pgTable("stock_move", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	operationId: uuid("operation_id").notNull(),
	productId: uuid("product_id").notNull(),
	batchId: uuid("batch_id"),
	huId: uuid("hu_id"),
	fromLocationId: uuid("from_location_id").notNull(),
	toLocationId: uuid("to_location_id").notNull(),
	fromStatus: quantStatus("from_status"),
	toStatus: quantStatus("to_status").notNull(),
	qty: numeric({ precision: 18, scale: 4 }).notNull(),
	uomId: uuid("uom_id").notNull(),
	userId: uuid("user_id"),
	movedAt: timestamp("moved_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_stock_move_operation").using("btree", table.operationId.asc().nullsLast().op("uuid_ops")),
	index("idx_stock_move_product").using("btree", table.productId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.operationId],
			foreignColumns: [operation.id],
			name: "stock_move_operation_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [product.id],
			name: "stock_move_product_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [batch.id],
			name: "stock_move_batch_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.huId],
			foreignColumns: [handlingUnit.id],
			name: "stock_move_hu_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.fromLocationId],
			foreignColumns: [location.id],
			name: "stock_move_from_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.toLocationId],
			foreignColumns: [location.id],
			name: "stock_move_to_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.uomId],
			foreignColumns: [uom.id],
			name: "stock_move_uom_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUser.id],
			name: "stock_move_user_id_fkey"
		}).onDelete("restrict"),
]);
