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
| Quality gate     | Hijau; uji integrasi & smoke lulus per 14-12-2026 (§7)                                              |
| Penggunaan nyata | Server pemilik hanya untuk uji coba. Belum siap data asli, lihat [`roadmap.md`](roadmap.md) Tahap 0 |

## 2. Menu & halaman

"Beres" = semua aksi yang didukung API bisa dipakai dari UI. Hak di bawah adalah hasil seed (§5).

| Menu (`menu.code`)    | Route                  | Yang ada                                                                                   | Yang belum                                                                |
| --------------------- | ---------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `inbound_receipts`    | `/inbound/receipts`    | Daftar, buat, tambah/hapus baris (barcode/Product ID persis), submit → LPN                              | Pilih supplier & catatan di UI; batal (use-case ada, **route API belum**) |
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

**Beranda (`/`)** bukan menu DB dan cukup sesi: jumlah receipt `DRAFT`, antrean putaway, delivery `DRAFT`, delivery `READY`,
dan transfer `DRAFT`, diambil dari `meta.total` API daftar yang ada, hanya untuk menu yang boleh dilihat user. Role tanpa
antrean (AUDITOR) melihat daftar halaman yang bisa dibuka. Menu `dashboard` dengan KPI (API §11.6) tetap Tahap 4.

**Keadaan layar di URL** (`useUrlParam`): `?doc=` dokumen terbuka dan `?status=DRAFT` (Receipt, Picking, Transfer), `?ref=`
dokumen di antrean Putaway & Delivery (tetap ditemukan walau ada di halaman antrean lain), `?site=`, `?category=`.

**Gaya visual:** datar di semua halaman (frontend §4.6, v0.3): pemisahnya garis, bukan kotak atau bayangan. Yang tetap berkotak
hanya kontrol (input, pilihan pelacakan, unggah gambar), badge, dan lapisan melayang (menu, dialog, toast).

**Tampilan data:** status memakai `StatusBadge` sesuai frontend §4.1 (keadaan normal cukup teks redup), qty tanpa nol ekor dengan pemisah ribuan sesuai bahasa
(`Qty`), dan kode memakai huruf mono (`CodeText`). Rasio UOM masih ditampilkan mentah (mis. `1000`), karena nilainya juga
dipakai sebagai isian.

**Form & tombol:** tambah data selalu lewat tombol "… baru" di `PageHeader` yang membuka `FormPanel` berlabel di atas tabel.
Di panel dokumen, satu-satunya tombol primer adalah aksi yang memajukan dokumen (`DocumentAction`); bila belum bisa, alasannya
tertulis di sampingnya. Form Lokasi tetap terbuka setelah simpan supaya beberapa bin bisa ditambah berurutan.

**Tabel sempit:** di ponsel dan tablet, kolom sekunder pindah ke bawah kolom utama, jadi tidak perlu geser ke samping. Yang tidak
tampil di tabel sempit: waktu dibuat (Produk), login terakhir (User, ada di panel user), dan gudang dokumen (ada di panel detail).

**Scan tanpa Enter:** scan beruntun mengisi beberapa isian terbuka: kode yang sama menambah qty, kode lain membuka isian baru. Operator
menekan Enter untuk menyimpan semuanya; sebelum itu aksi utama dokumen tertahan. Scan dikenali dari kecepatan ketik dan jeda 150 ms
(`scan-rows.ts`). Isian yang belum disimpan hilang bila halaman ditinggalkan.

**Scan baris dokumen** (Receipt, Picking, Transfer): kolom kode fokus sejak dokumen `DRAFT` dibuka, dan scan beruntun diproses satu
per satu. Scan produk yang sudah ada di daftar menambah qty barisnya; produk lain menjadi baris baru. Baris Picking/Transfer yang
binnya sudah dipilih tidak ditambah lagi (scan berikutnya membuat baris baru), supaya satu produk bisa memakai beberapa bin.
Qty kembali ke 1 setelah tiap baris; Enter di isian qty pindah ke isian kode; qty berisi 8 digit atau lebih ditolak karena
hampir pasti barcode. Kode yang gagal tertulis di bawah form sampai ditutup, dan aksi utama dokumen menunggu scan terakhir tersimpan.
Daftar kegagalan hanya ada di layar: hilang bila dokumen lain dibuka atau halaman dimuat ulang.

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
| Delivery | `OUT_DELIVERY` | `DLV-{YYYY}-{6}` | `DRAFT` → allocate → `READY` → `DONE`     | Quant dikurangi + ledger ke `VIRT-CUSTOMER`; LPN utuh → `SHIPPED`         |
| Transfer | `INT_TRANSFER` | `TRF-{YYYY}-{6}` | `DRAFT` (isi bin asal & tujuan) → `DONE`  | Quant pindah bin + ledger; LPN utuh ikut pindah        |

- Submit receipt membuat **satu LPN pallet per baris** (`LPN-{YYYY}-{6}`), tanpa melihat flag `enable_lpn`.
- Di UI, produk dicari dengan barcode atau Product ID yang **persis sama** (`findProductByCode`); kode yang hanya mirip
  ditolak. Confirm receipt/delivery/transfer dan hapus baris selalu lewat `ConfirmDialog`.
- Nomor dokumen & LPN diambil dari `doc_counter` per scope + tahun **UTC**.
- Delivery & transfer mengambil quant menurut urutan `id`, bukan FIFO atau FEFO. Stok dicek ulang di bawah kunci
  saat confirm; bila kurang → `INSUFFICIENT_STOCK` dan seluruh transaksi batal.
- Ledger mencatat qty base dengan UOM produk (`ledgerUomId`); UOM yang diisi di dokumen hanya ada di `operation_line`.
- **LPN utuh** (D-19, D-30; `use-cases/hu-identity.ts`): LPN ikut pindah/terkirim hanya bila seluruh sisa isinya diambil satu dokumen
  ke satu tujuan. Sebagian → LPN tetap di binnya, barang yang diambil menjadi stok tanpa LPN (`hu_id` NULL di quant tujuan dan ledger).
  Habis dibagi ke beberapa bin → `EMPTY`. LPN `SHIPPED`/`EMPTY` tidak punya lokasi.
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
| `/master/products`                                                       | GET, POST (multipart)                    | `master_products`; `?options=true&code=` (satu produk, kode persis) juga view `inbound_receipts`, `outbound_picking`, `internal_transfers` |
| `/master/uom` · `/{id}`                                                  | GET, POST · GET, PATCH, DELETE           | `master_uom` (opsi dropdown: juga view `master_products`)                                              |
| `/master/uom/categories` · `/{id}` · `/master/uom/convert`               | GET, POST · PATCH, DELETE · POST         | `master_uom` (convert = view)                                                                          |
| `/master/sites` · `/{id}`                                                | GET, POST · GET, PATCH, DELETE           | `master_sites`                                                                                         |
| `/master/warehouses` · `/{id}`                                           | GET, POST · PATCH, DELETE                | `master_sites`; GET = opsi gudang, juga view `master_locations`, `inventory_stock`, `inbound_receipts`, `outbound_picking`, `internal_transfers` |
| `/master/locations` · `/{id}`                                            | GET, POST · GET, PATCH, DELETE           | `master_locations`; `?options=true&warehouse_id=` (bin STOCK aktif) juga view `inbound_putaway`, `outbound_picking`, `internal_transfers` |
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
| G-4  | `stock_move` belum punya trigger anti UPDATE/DELETE (BR-4), belum ada CHECK BR-10                                                                     | migrasi `0006`                                               | Ledger bisa diubah lewat SQL                                       |
| G-5  | Tidak ada reservasi: beberapa delivery bisa READY atas stok yang sama, yang terlambat gagal saat confirm (BR-3 belum dipenuhi)                        | `deliveries.ts`, `transfers.ts`                              | Kekurangan stok baru ketahuan di akhir                             |
| G-6  | `cancelReceipt` tidak punya route API                                                                                                                 | `api/v1/inbound/receipts/[id]/route.ts`                      | Receipt salah buat tidak bisa dibatalkan                           |
| G-7  | "Dipakai" untuk lokasi hanya menghitung anak, bukan stok/operasi                                                                                      | `repos/locations.ts` `inUse`                                 | Tipe bin berstok bisa diubah; hapus → 409, bukan nonaktif otomatis |
| G-8  | Uji integrasi (Postgres nyata) belum ada untuk stock, UOM, dan site; receipt, delivery & transfer baru diuji untuk alur sukses, satuan ledger, aturan LPN utuh, dan dua delivery paralel, belum untuk batal & stok kurang             | `packages/infrastructure/test`                               | SQL & kunci konkurensi belum terbukti                              |
| G-9  | Transisi ilegal dilempar sebagai `BUSINESS_RULE` (422) dengan reason `INVALID_TRANSITION`; kontrak API: code `INVALID_TRANSITION` (409)               | use-case operasi                                             | Klien API menerima status yang berbeda dari kontrak                |
| G-10 | Dropdown bin memuat maksimal 200 bin per gudang (sisanya hanya disebut jumlahnya, belum bisa dicari) | `features/shared/bin-select.tsx` | Bin ke-201 dan seterusnya tidak bisa dipilih |
| G-11 | Baris dokumen diurutkan menurut `id` acak, bukan urutan ditambahkan; `operation_line` tidak punya kolom waktu (perlu migrasi) | `loadLines` di repo operasi | Hasil scan terakhir muncul di posisi acak, sulit dicek dengan mata |

### 6.2 Penyimpangan sadar dari spesifikasi

Ini keadaan slice saat ini, bukan bug. Saat mengerjakan modul terkait, ikuti target kecuali pemilik memutuskan lain.

| Topik               | Target (`docs/`)                                                          | Sekarang                                                                                   |
| ------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Endpoint operasi    | Generik `/operations/{id}/{ready,claim,start,scan,submit,confirm,cancel}` | Route per menu (§4)                                                                        |
| Tipe operasi        | Menu & aturan dibaca dari `operation_type`                                | Konstanta di use-case; kolom `require_*`, `allowed_from_status`, `to_status` belum dibaca  |
| Beranda             | Menu `dashboard` (`/dashboard`) dengan KPI operasional                    | `/` cukup sesi, hanya hitungan antrean dari API yang ada; tanpa menu & endpoint baru       |
| Ikon menu di DB     | `menu.icon` = ikon katalog FE                                             | Sama untuk DB baru; DB lama tetap `box` (seed tak mengubah baris). Aplikasi tidak membacanya |
| Produk              | `sku`, `status`, `track_level`, `base_uom_id`/`sale_uom_id`, flag `use_*` | `code` otomatis, satu `uom_id`, `traceability` (`NONE`/`BATCH`/`SERIAL`)                   |
| UOM                 | Daftar UOM + `product_packaging` per produk                               | Kategori + rasio gaya Odoo; belum ada packaging                                            |
| Tahun nomor dokumen | Zona waktu gudang (BR-24), format dari setting                            | Tahun UTC, format tetap di kode                                                            |
| Role                | INV_CONTROLLER & AUDITOR: inbound/internal/outbound **lihat**; role ERP   | INV_CONTROLLER penuh, AUDITOR tanpa akses di tiga modul itu; ada STAFF; belum ada role ERP |
| Feature flag        | ±20 setting                                                               | 4 setting; hanya `enable_multi_site` yang berefek pada fitur, `enable_lpn` belum dibaca    |

## 7. Pengujian & quality gate

Hasil pada 14-12-2026 (Node 22, pnpm 10):

| Perintah                | Hasil            | Rincian                                                                             |
| ----------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| `pnpm quality`          | **Lulus**        | format, lint, type-check, tes unit (domain 14, application 56, db 3, web 90), build |
| `pnpm test:integration` | **Lulus**        | db 9, infrastructure 24 (Postgres 14, Testcontainers)                               |
| `scripts/smoke.sh`      | **Lulus**        | 34 pemeriksaan, build produksi dengan DB seed segar                                 |

Cakupan tes: unit use-case untuk semua fitur (satu alur sukses per operasi stok), sinkron menu, ikon, & guard halaman, keadaan di URL, format qty & status,
kontras warna, aturan migrasi. Integrasi: migrasi dari nol & upgrade, auth, matriks RBAC, users, locations, products, aturan LPN utuh, satuan ledger.

Dicoba di browser dengan build produksi dan Postgres nyata (14-12-2026): receipt dengan scan beruntun → putaway → konfirmasi, delivery,
dan transfer, sebagai `admin` maupun `staff`; `quant` cocok dengan `stock_move`. Pengambilan
sebagian membiarkan LPN `INTACT` di binnya. Ini uji manual, bukan pengganti uji integrasi yang diminta G-8.

## 8. Riwayat perubahan

| Commit               | Isi                                                                     |
| -------------------- | ----------------------------------------------------------------------- |
| `faa434d`            | Boilerplate: auth, RBAC, users, halaman contoh                          |
| `7993603`, `2d225ad` | Master produk (schema `0002`) — posisi `main`                           |
| `cc47194`            | Master UOM (`0003`)                                                     |
| `cc73491`            | Site & gudang, lokasi, receipt + putaway, stock on hand (`0004`–`0006`) |
| `8761fa4`            | Delivery, transfer internal, mockup seed                                |
| `b921e6c`            | Menghapus halaman contoh Sample Items (`0007`)                          |
| belum di-commit      | UI operasi: cegah salah produk/gudang, konfirmasi aksi final, status error, paging |
| belum di-commit      | Menu & navigasi: ikon berbeda per grup, istilah seragam, tombol ke langkah berikutnya, pilihan di URL, Beranda |
| belum di-commit      | Keterbacaan data: badge status, format qty (dan penolakan input `1.500`), kode mono, tabel Produk ringkas, istilah |
| belum di-commit      | Form & tombol: tinggi kontrol seragam (44px di layar sentuh), garis input ≥ 3:1, satu pola tambah data, aksi utama dokumen, dialog hapus merah, lint kelas warna di luar token |
| belum di-commit      | Gaya datar v0.3: kerangka tanpa lembar melayang, tabel, panel dokumen, form, antrean, Beranda, dan login tanpa kotak; status normal diredam |
| belum di-commit      | Tabel mengikuti lebarnya sendiri (ponsel & tablet tanpa geser ke samping); scan beruntun di Receipt, Picking, Transfer tanpa ada kode yang hilang |
| belum di-commit      | G-1: lookup produk & bin untuk role operasional (`findProductOption`, `listBinOptions`, `authorizeAnyView`); daftar master tetap tertutup |
| belum di-commit      | G-3: LPN yang diambil sebagian tetap di binnya; hanya LPN utuh yang pindah atau `SHIPPED` |
| belum di-commit      | G-2: `stock_move.uom_id` = UOM produk, sama dengan satuan qty-nya |
