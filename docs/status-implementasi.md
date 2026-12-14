# Status Implementasi — WMS v2

**Apa yang benar-benar ada di kode repo ini, apa yang menyimpang dari spesifikasi target, dan celah yang sudah diketahui.**

Diperiksa terhadap kode: 14 Desember 2026 · branch `enhancement-boilerplate` · commit `b921e6c` · schema `0007`

> Dokumen **hidup**: wajib diperbarui di perubahan yang sama dengan kodenya. Bila dokumen ini berbeda dengan
> kode, kode yang benar, lalu perbaiki dokumen ini. Rencana ke depan ada di [`roadmap.md`](roadmap.md);
> peta semua dokumen di [`README.md`](README.md).

---

## 1. Ringkasan

| Area             | Keadaan                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| Fondasi          | Selesai: monorepo, auth + sesi, RBAC, audit log, design system, CI, deploy Docker                   |
| Fitur WMS        | 11 submenu aktif dari 32 submenu target (§2)                                                        |
| Alur stok        | Receipt, delivery, dan bin-to-bin transfer manual, **hanya produk `traceability = NONE`**           |
| Migrasi          | `0001`–`0007`. Branch `main` dan server uji coba pemilik masih di `0002` (per 14-12-2026)           |
| Quality gate     | **Merah** di commit yang diperiksa (§7)                                                             |
| Penggunaan nyata | Server pemilik hanya untuk uji coba. Belum siap data asli, lihat [`roadmap.md`](roadmap.md) Tahap 0 |

## 2. Menu & halaman

"Beres" = semua aksi yang didukung API bisa dipakai dari UI. Hak di bawah adalah hasil seed (§5).

| Menu (`menu.code`)    | Route                  | Yang ada                                                                                   | Yang belum                                                                |
| --------------------- | ---------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `inbound_receipts`    | `/inbound/receipts`    | Daftar, buat, tambah/hapus baris (cari barcode), submit → LPN                              | Pilih supplier & catatan di UI; batal (use-case ada, **route API belum**) |
| `inbound_putaway`     | `/inbound/putaway`     | Antrean receipt ter-submit, pilih bin per baris, confirm → stok bertambah                  | Scan LPN/bin                                                              |
| `outbound_picking`    | `/outbound/picking`    | Daftar, buat, tambah/hapus baris, allocate bin, tandai READY                               | Batal & ubah header di UI (API sudah ada); reservasi; FEFO                |
| `outbound_deliveries` | `/outbound/deliveries` | Antrean READY, confirm → stok berkurang                                                    | Staging, dock, surat jalan, riwayat                                       |
| `internal_transfers`  | `/internal/transfers`  | Daftar, buat, baris, bin asal & tujuan, confirm (satu gudang)                              | Batal & ubah header di UI (API sudah ada); antar gudang                   |
| `inventory_stock`     | `/inventory/stock`     | Daftar quant + filter gudang, status, pencarian                                            | Roll-up UOM bertingkat (FR-INV-2)                                         |
| `master_products`     | `/master/products`     | Daftar (filter, paging, sort) & **buat** dengan gambar; kode `PRD-000001` otomatis dari DB | **Ubah & hapus**, status aktif, packaging, flag batch/expiry/FEFO         |
| `master_uom`          | `/master/uom`          | CRUD kategori & satuan (Type + Ratio gaya Odoo), panel konversi                            | Packaging per produk                                                      |
| `master_sites`        | `/master/sites`        | CRUD site & gudang (timezone IANA); tunduk flag `enable_multi_site`                        | —                                                                         |
| `master_locations`    | `/master/locations`    | CRUD bin; lokasi sistem read-only — **pola CRUD acuan**                                    | Cek "dipakai" belum melihat stok (§6 G-7)                                 |
| `admin_users`         | `/admin/users`         | Kelola user & role, reset password, aktif/nonaktif, buka kunci, cabut sesi                 | —                                                                         |

**Submenu target yang belum ada:** `inbound_orders`, `internal_carton_break`, `internal_quarantine`,
`outbound_orders`, `outbound_scrap`, `outbound_scrap_approval`, `inventory_units`, `inventory_trace`,
`inventory_adjustment`, `master_partners`, `master_batches`, `master_reason_codes`, `config_operation_types`,
`config_settings`, `reports_stock`, `reports_movement`, `reports_traceability`, `admin_roles`, `admin_access`,
`admin_audit`, `admin_integration`. Menu induk `dashboard`, `config`, dan `reports` juga belum ada. Handheld
(`/hh`), worker, ERP, dan cetak label belum ada sama sekali.

## 3. Alur stok yang berjalan

Tiap langkah = satu transaksi: `authorize` → kunci baris `operation` (`FOR UPDATE`) → cek status → tulis → audit.

| Alur     | Tipe operasi   | Nomor            | Status yang dilalui                       | Efek saat confirm                                                         |
| -------- | -------------- | ---------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| Receipt  | `RCV_SUPPLIER` | `RCV-{YYYY}-{6}` | `DRAFT` → submit → `IN_PROGRESS` → `DONE` | Quant `AVAILABLE` + ledger dari `VIRT-SUPPLIER`; LPN `PENDING` → `INTACT` |
| Delivery | `OUT_DELIVERY` | `DLV-{YYYY}-{6}` | `DRAFT` → allocate → `READY` → `DONE`     | Quant dikurangi + ledger ke `VIRT-CUSTOMER`; LPN → `SHIPPED`              |
| Transfer | `INT_TRANSFER` | `TRF-{YYYY}-{6}` | `DRAFT` (isi bin asal & tujuan) → `DONE`  | Quant pindah bin + ledger; `handling_unit.location_id` ikut pindah        |

- Submit receipt membuat **satu LPN pallet per baris** (`LPN-{YYYY}-{6}`), tanpa melihat flag `enable_lpn`.
- Nomor dokumen & LPN diambil dari `doc_counter` per scope + tahun **UTC**.
- Delivery & transfer mengambil quant menurut urutan `id`, bukan FIFO atau FEFO. Stok dicek ulang di bawah kunci
  saat confirm; bila kurang → `INSUFFICIENT_STOCK` dan seluruh transaksi batal.
- Batal: receipt dan transfer hanya saat `DRAFT`; delivery saat `DRAFT` atau `READY`.
- Produk `BATCH`/`SERIAL` ditolak dengan `NOT_SUPPORTED`. Tabel `batch` ada, tetapi belum dipakai.

## 4. API `/api/v1`

Semua route selain login, refresh, dan logout memakai `authed()`; RBAC ditegakkan di use-case.

| Route                                                                    | Method                                   | Menu · aksi                                                                                            |
| ------------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/auth/login` · `/logout` · `/me` · `/change-password`                   | POST · POST · GET · POST                 | sesi                                                                                                   |
| `/auth/refresh`                                                          | GET, POST                                | cookie refresh (GET = navigasi dari `proxy.ts`)                                                        |
| `/admin/users` · `/admin/users/{id}`                                     | GET, POST · PATCH                        | `admin_users`                                                                                          |
| `/admin/users/{id}/roles` · `/{id}/{action}`                             | PUT · POST                               | `admin_users`                                                                                          |
| `/admin/roles`                                                           | GET                                      | `admin_users`                                                                                          |
| `/master/products`                                                       | GET, POST (multipart)                    | `master_products`                                                                                      |
| `/master/uom` · `/{id}`                                                  | GET, POST · GET, PATCH, DELETE           | `master_uom` (opsi dropdown: juga view `master_products`)                                              |
| `/master/uom/categories` · `/{id}` · `/master/uom/convert`               | GET, POST · PATCH, DELETE · POST         | `master_uom` (convert = view)                                                                          |
| `/master/sites` · `/{id}`                                                | GET, POST · GET, PATCH, DELETE           | `master_sites`                                                                                         |
| `/master/warehouses` · `/{id}`                                           | GET, POST · PATCH, DELETE                | `master_sites`; GET = opsi gudang, juga view `master_locations`, `inventory_stock`, `inbound_receipts` |
| `/master/locations` · `/{id}`                                            | GET, POST · GET, PATCH, DELETE           | `master_locations`                                                                                     |
| `/inbound/receipts` · `/{id}`                                            | GET, POST · GET, PATCH                   | `inbound_receipts`                                                                                     |
| `/inbound/receipts/{id}/lines` · `/lines/{lineId}`                       | POST · DELETE                            | `inbound_receipts` · edit                                                                              |
| `/inbound/receipts/{id}/submit`                                          | POST                                     | `inbound_receipts` · edit                                                                              |
| `/inbound/putaway`                                                       | GET                                      | `inbound_putaway` · view                                                                               |
| `/inbound/receipts/{id}/lines/{lineId}/putaway` · `/{id}/confirm`        | POST                                     | `inbound_putaway` · edit                                                                               |
| `/outbound/picking` · `/{id}`                                            | GET, POST · GET, PATCH, DELETE (= batal) | `outbound_picking` (batal = edit)                                                                      |
| `/outbound/picking/{id}/lines` · `/lines/{lineId}`                       | POST · DELETE                            | `outbound_picking` · edit                                                                              |
| `/outbound/picking/{id}/lines/{lineId}/allocate` · `/{id}/ready`         | POST                                     | `outbound_picking` · edit                                                                              |
| `/outbound/deliveries` · `/{id}/confirm`                                 | GET · POST                               | `outbound_deliveries` · view / edit                                                                    |
| `/internal/transfers` · `/{id}`                                          | GET, POST · GET, PATCH, DELETE (= batal) | `internal_transfers` (batal = edit)                                                                    |
| `/internal/transfers/{id}/lines` · `/lines/{lineId}`                     | POST · DELETE                            | `internal_transfers` · edit                                                                            |
| `/internal/transfers/{id}/lines/{lineId}/from` · `/to` · `/{id}/confirm` | POST                                     | `internal_transfers` · edit                                                                            |
| `/inventory/stock`                                                       | GET                                      | `inventory_stock` · view                                                                               |
| `/files/{...key}`                                                        | GET                                      | sesi (gambar produk)                                                                                   |

Di luar `/api/v1`: `/api/health` (proses hidup) dan `/api/ready` (DB + versi schema).

## 5. Data: migrasi & seed

| Migrasi                   | Isi                                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `0001_baseline`           | User, role, menu, RBAC, `app_setting`, audit, refresh token, `sample_item` (tak terpakai)                                              |
| `0002_products`           | `uom`, `product`                                                                                                                       |
| `0003_uom_categories`     | `uom_category`, `ratio_to_ref`, satuan referensi                                                                                       |
| `0004_sites_warehouses`   | `site`, `warehouse`                                                                                                                    |
| `0005_locations`          | `location` + lokasi sistem                                                                                                             |
| `0006_inbound_ops`        | `partner`, `batch`, `handling_unit`, `operation(_type/_line)`, `quant`, `stock_move`, `doc_counter` (dipakai juga outbound & transfer) |
| `0007_remove_sample_menu` | Menghapus menu contoh; tabel `sample_item` sengaja dibiarkan                                                                           |

`seed.sql` (idempoten, dijalankan di **setiap** deploy): 17 menu, 6 role, 2 user, UOM, site `MAIN`, gudang `WH1`
dengan 5 lokasi, 7 lokasi sistem, 3 tipe operasi, 5 produk uji `TEST-*`, dan **mockup transaksi `MOCK-*`**.

> **Mockup di seed — keputusan pemilik (14-12-2026):** boleh ikut terpasang karena server hanya untuk uji coba.
> Sebelum server dipakai untuk data asli, mockup **wajib** dipisahkan dari seed: stok demo yang sudah habis atau
> pindah dibuat ulang di tiap deploy, dan stok itu tidak punya baris ledger.

**Hak per role (V/C/E/D):** ADMIN semua · INV_CONTROLLER semua kecuali `admin` · SUPERVISOR inbound, outbound,
internal penuh; inventory & master lihat · OPERATOR dan STAFF inbound, outbound, internal VCE; inventory lihat ·
AUDITOR inventory & master lihat.

## 6. Penyimpangan & celah

### 6.1 Celah yang perlu diperbaiki

| ID   | Celah                                                                                                                                                 | Lokasi                                                       | Dampak                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| G-1  | STAFF & OPERATOR punya hak operasi, tetapi UI mengambil produk & bin lewat `/master/products` dan `/master/locations`, yang membalas 403 untuk mereka | `features/{inbound-*,outbound-picking,internal-transfers}`   | Tidak bisa menambah baris, putaway, allocate, atau isi bin         |
| G-2  | `stock_move.qty` berisi qty **base**, tetapi `uom_id` diisi UOM baris transaksi                                                                       | `confirm*` di `receipts.ts`, `deliveries.ts`, `transfers.ts` | Ledger salah baca bila UOM baris ≠ UOM produk                      |
| G-3  | Pengambilan **sebagian** isi LPN tetap mengubah seluruh LPN: delivery menandai `SHIPPED`, transfer memindah `location_id`                             | `markHuShipped`, `moveHu`                                    | LPN berstatus terkirim/pindah padahal sisa stoknya masih di bin    |
| G-4  | `stock_move` belum punya trigger anti UPDATE/DELETE (BR-4), belum ada CHECK BR-10                                                                     | migrasi `0006`                                               | Ledger bisa diubah lewat SQL                                       |
| G-5  | Tidak ada reservasi: beberapa delivery bisa READY atas stok yang sama, yang terlambat gagal saat confirm (BR-3 belum dipenuhi)                        | `deliveries.ts`, `transfers.ts`                              | Kekurangan stok baru ketahuan di akhir                             |
| G-6  | `cancelReceipt` tidak punya route API                                                                                                                 | `api/v1/inbound/receipts/[id]/route.ts`                      | Receipt salah buat tidak bisa dibatalkan                           |
| G-7  | "Dipakai" untuk lokasi hanya menghitung anak, bukan stok/operasi                                                                                      | `repos/locations.ts` `inUse`                                 | Tipe bin berstok bisa diubah; hapus → 409, bukan nonaktif otomatis |
| G-8  | Uji integrasi (Postgres nyata) belum ada untuk receipt, delivery, transfer, stock, UOM, dan site; alur stok hanya diuji dengan repo palsu             | `packages/infrastructure/test`                               | SQL & kunci konkurensi belum terbukti                              |
| G-9  | Transisi ilegal dilempar sebagai `BUSINESS_RULE` (422) dengan reason `INVALID_TRANSITION`; kontrak API: code `INVALID_TRANSITION` (409)               | use-case operasi                                             | Klien API menerima status yang berbeda dari kontrak                |
| G-10 | Dropdown bin memuat maksimal 200 bin; daftar dokumen di halaman operasi tetap 50 baris dan stock on hand 200 baris, tanpa paging                      | fitur operasi FE                                             | Data di luar batas tidak terlihat                                  |

### 6.2 Penyimpangan sadar dari spesifikasi

Ini keadaan slice saat ini, bukan bug. Saat mengerjakan modul terkait, ikuti target kecuali pemilik memutuskan lain.

| Topik               | Target (`docs/`)                                                          | Sekarang                                                                                   |
| ------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Endpoint operasi    | Generik `/operations/{id}/{ready,claim,start,scan,submit,confirm,cancel}` | Route per menu (§4)                                                                        |
| Tipe operasi        | Menu & aturan dibaca dari `operation_type`                                | Konstanta di use-case; kolom `require_*`, `allowed_from_status`, `to_status` belum dibaca  |
| Produk              | `sku`, `status`, `track_level`, `base_uom_id`/`sale_uom_id`, flag `use_*` | `code` otomatis, satu `uom_id`, `traceability` (`NONE`/`BATCH`/`SERIAL`)                   |
| UOM                 | Daftar UOM + `product_packaging` per produk                               | Kategori + rasio gaya Odoo; belum ada packaging                                            |
| Tahun nomor dokumen | Zona waktu gudang (BR-24), format dari setting                            | Tahun UTC, format tetap di kode                                                            |
| Role                | INV_CONTROLLER & AUDITOR: inbound/internal/outbound **lihat**; role ERP   | INV_CONTROLLER penuh, AUDITOR tanpa akses di tiga modul itu; ada STAFF; belum ada role ERP |
| Feature flag        | ±20 setting                                                               | 4 setting; hanya `enable_multi_site` yang berefek pada fitur, `enable_lpn` belum dibaca    |

## 7. Pengujian & quality gate

Hasil dijalankan pada 14-12-2026 (Node 22, pnpm 10):

| Perintah                 | Hasil            | Rincian                                                                                                                                            |
| ------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`      | **Gagal**        | 48 berkas kode belum diformat Prettier                                                                                                             |
| `pnpm lint`              | **Gagal**        | 2 impor tak terpakai (`ports/index.ts`, `contracts/src/receipts.ts`); 3 error `set-state-in-effect` (`sites-feature.tsx`, `uom-convert-panel.tsx`) |
| `pnpm type-check`        | **Gagal**        | `packages/application/test/uom.test.ts:69-70` — argumen `active` tidak diisi                                                                       |
| `pnpm test`              | **Gagal**        | 1 tes: `parity.test.ts` menolak baris penutup `0006` karena `VALUES` ditulis di baris baru. Lulus: domain 14, application 38, web 56, db 2 dari 3  |
| `pnpm test:integration`  | Belum dijalankan | Docker tidak merespons di mesin pemeriksa                                                                                                          |
| `pnpm build`, `smoke.sh` | Belum dijalankan | —                                                                                                                                                  |

Untuk `parity.test.ts`: longgarkan regex di tes (`\s+VALUES`), jangan mengubah berkas migrasinya.

Cakupan tes: unit use-case untuk semua fitur (satu alur sukses per operasi stok), sinkron menu & guard halaman,
kontras warna, aturan migrasi. Integrasi: migrasi dari nol & upgrade, auth, matriks RBAC, users, locations, products.

## 8. Riwayat perubahan

| Commit               | Isi                                                                     |
| -------------------- | ----------------------------------------------------------------------- |
| `faa434d`            | Boilerplate: auth, RBAC, users, halaman contoh                          |
| `7993603`, `2d225ad` | Master produk (schema `0002`) — posisi `main`                           |
| `cc47194`            | Master UOM (`0003`)                                                     |
| `cc73491`            | Site & gudang, lokasi, receipt + putaway, stock on hand (`0004`–`0006`) |
| `8761fa4`            | Delivery, transfer internal, mockup seed                                |
| `b921e6c`            | Menghapus halaman contoh Sample Items (`0007`)                          |
