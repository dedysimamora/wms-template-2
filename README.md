# Levytech WMS (v2)

Warehouse Management System single-tenant yang ditulis ulang **halaman demi halaman** di atas fondasi berlapis
(Clean/Hexagonal): auth & sesi, RBAC per menu dan per aksi, audit log, design system, dan deploy Docker.

**Yang sudah ada:** master data (produk, satuan, site & gudang, lokasi), penerimaan barang + putaway, picking +
pengiriman, transfer antar bin, dan stock on hand, untuk produk tanpa batch/serial. **Belum ada:** PO/SO, reservasi,
FEFO, batch/serial, adjustment, laporan, handheld, dan integrasi ERP.

| Ingin tahu…                                               | Baca                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| Aturan kerja, invarian, jebakan (**wajib untuk agen AI**) | [`AGENTS.md`](AGENTS.md)                                     |
| Fitur, API, schema yang benar-benar ada, dan celahnya     | [`docs/status-implementasi.md`](docs/status-implementasi.md) |
| Rencana berikutnya & keputusan terbuka                    | [`docs/roadmap.md`](docs/roadmap.md)                         |
| Spesifikasi target & arsip                                | [`docs/README.md`](docs/README.md)                           |

`CLAUDE.md` mengimpor `AGENTS.md`, jadi semua agen membaca aturan yang sama.

## Halaman & hak akses

| Modul     | Halaman                                                                 | ADMIN | STAFF             |
| --------- | ----------------------------------------------------------------------- | ----- | ----------------- |
| Inbound   | `/inbound/receipts`, `/inbound/putaway`                                 | penuh | lihat/tambah/ubah |
| Outbound  | `/outbound/picking`, `/outbound/deliveries`                             | penuh | lihat/tambah/ubah |
| Internal  | `/internal/transfers`                                                   | penuh | lihat/tambah/ubah |
| Inventory | `/inventory/stock`                                                      | penuh | lihat             |
| Master    | `/master/products`, `/master/uom`, `/master/sites`, `/master/locations` | penuh | tidak bisa (403)  |
| Admin     | `/admin/users`                                                          | penuh | tidak bisa (403)  |

`/master/locations` adalah **pola CRUD acuan** untuk halaman baru. STAFF sama haknya dengan OPERATOR; matriks enam role
ada di `packages/db/seed/seed.sql` §4. STAFF bisa menyelesaikan semua alur operasi: produk dan bin
dicari lewat lookup ringkas, tanpa hak ke menu Master.

User awal (seed): `admin` dan `staff`, password awal keduanya **`ChangeMe123!`** — wajib diganti
saat login pertama. Seed juga mengisi produk uji `TEST-*` dan transaksi contoh `MOCK-*`, jadi ketiga alur stok bisa
langsung dicoba setelah `pnpm db:reset`.

## Stack

Next.js 16 (App Router, fullstack, `output: standalone`) · TypeScript · PostgreSQL 14+ · Drizzle ORM ·
pnpm + Turborepo · zod · jose + argon2 · TanStack Query · react-hook-form · next-intl · next-themes ·
Tailwind 4 · Vitest + Testcontainers. Alasan pilihan: `docs/adr-tech-stack-wms-baseline.md`.

## Menjalankan di laptop

Butuh: Node 22.15+, pnpm 10, Docker (untuk Postgres & uji integrasi).

```bash
pnpm install
cp .env.example .env          # sekali saja
pnpm db:up                    # Postgres dev di localhost:5433
pnpm db:reset                 # migrate + seed (DB dev dihapus & dibuat ulang)
pnpm dev                      # http://localhost:3000
```

Setelah `git pull` yang membawa migrasi baru: jalankan `pnpm db:migrate`, lalu samakan `SCHEMA_MAX_VERSION` di `.env`
dengan `.env.example` (bila tertinggal, `/api/ready` gagal).

| Perintah                                             | Fungsi                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm test`                                          | Unit test (domain, use-case dgn repo palsu, sinkron menu, guard page)   |
| `pnpm test:integration`                              | Uji dengan Postgres sungguhan (Testcontainers — Docker harus jalan)     |
| `pnpm lint` · `pnpm type-check` · `pnpm format`      | Kualitas kode                                                           |
| `pnpm build`                                         | Build produksi (standalone)                                             |
| `pnpm db:migrate` · `pnpm db:seed` · `pnpm db:reset` | Database                                                                |
| `bash scripts/smoke.sh`                              | Uji HTTP end-to-end auth + RBAC ke server yang berjalan (DB seed segar) |
| `pnpm quality`                                       | format + lint + type-check + test + build sekaligus                     |

## Peta kode

```
apps/web                      Next.js = adapter (UI + HTTP). Tidak berisi aturan bisnis.
  src/app/(public)            login, change-password
  src/app/(protected)         halaman ber-sesi; SETIAP page.tsx wajib requirePageAccess('<menu>'), kecuali Beranda
  src/app/api/v1              route handler: validasi zod → panggil use-case → envelope JSON
  src/features/<fitur>        komponen client + services (panggilan API) per fitur
  src/components              design system (ui/, blocks/, layout/)
  src/config/app.config.ts    katalog menu FE (harus sama dengan menu di seed — dijaga tes)
  src/server                  guard halaman, sesi (cookie), wrapper `authed()`, CSRF
  src/proxy.ts                cek token ringan + auto-refresh + paksa ganti password
  brands/<id>                 logo & warna per klien (BRAND_ID saat build); `default` = Levytech WMS (teal)
packages/domain               aturan murni tanpa dependensi (RBAC bitmask, DomainError, konversi UOM)
packages/contracts            schema zod + DTO (dipakai server & form FE)
packages/application          PORT (interface repo) + USE-CASE (authorize → aturan → tulis → audit)
packages/infrastructure       adapter Drizzle (repos/), UnitOfWork (transaksi), argon2/jose, container
packages/db                   migrations/*.sql (sumber kebenaran), seed/seed.sql, schema.ts (hasil introspeksi)
packages/config               validasi environment (zod)
deploy/                       docker-compose produksi satu server + contoh env
docs/                         status & roadmap (hidup) + spesifikasi target + arsip — peta: docs/README.md
```

Aturan dependensi (ditegakkan ESLint): `domain` ← `contracts` ← `application` ← `infrastructure` ← `apps/web`.
Use-case tidak boleh mengimpor Next/Drizzle/pg — hanya port.

## Alur satu request (contoh: staff menghapus lokasi)

```
Browser ──DELETE /api/v1/master/locations/{id}──▶ route.ts
  authed(): cookie access_token valid? CSRF cocok? (else 401/403)
  └─▶ deleteLocation(uow, userId, id)              ← packages/application
        uow.run(tx):  authorize(r, user, 'master_locations', 'delete')  → STAFF tak punya → 403 FORBIDDEN
                      lock baris → delete → audit_log                 (satu transaksi)
  ◀── { success:false, error:{ code:'FORBIDDEN', ... } }  (status 403)
```

Tombol "Hapus" juga tidak dirender untuk user tanpa hak hapus (`canDelete` dari page.tsx), tapi itu hanya
kenyamanan — **penegakan sebenarnya selalu di server**.

## Auth & sesi (ringkas)

- **Login** → access token JWT (15 mnt, cookie httpOnly) + refresh token (7 hari, cookie path
  `/api/v1/auth`, disimpan sebagai hash) + cookie `user_session` (menu & role terenkripsi, untuk UI).
- **Refresh rotasi one-time-use**: token lama dipakai ulang di luar grace 30 dtk → seluruh sesi
  (family) dicabut. Access token habis saat navigasi → `proxy.ts` mengarahkan ke `/api/v1/auth/refresh`.
- **Lockout**: 5× gagal → terkunci 15 menit (`app_setting`). Pesan gagal identik (anti-enumerasi).
- **Wajib ganti password** saat login pertama / setelah reset admin — API lain diblok (403).
- **Nonaktifkan user** → hak hilang seketika + semua refresh token dicabut.
- **CSRF**: same-origin + double-submit token (`x-csrf-token`) untuk semua mutasi.
- **Pengaman**: tidak bisa menonaktifkan diri sendiri; perubahan yang menyisakan nol admin ditolak (`LAST_ADMIN`).

Detail desain: `docs/auth-session-wms-baseline.md`, `docs/frontend-design-wms-baseline.md` §5–7.

## Cara menambah halaman baru (checklist)

Contoh: halaman **Reason Codes** di `/master/reason-codes` → `menu.code` = `master_reason_codes`
(konvensi: route tanpa `/` awal, `/` dan `-` → `_`). Salin dari file acuan `locations`
(fitur FE: `master-locations`) di tiap langkah.

**Database**

1. Buat migrasi BARU `packages/db/migrations/000N_<nama>.sql` + entri di `meta/_journal.json`
   (`when` lebih besar dari entri sebelumnya) dan naikkan `SCHEMA_MAX_VERSION` (config, compose,
   `.env.example`, `.env` lokal). Migrasi lama beku; contoh: `0005_locations.sql`. Tutup berkas
   dengan `INSERT INTO schema_migration(...) VALUES (...);`.
2. `packages/db/seed/seed.sql` — tambah menu `master_reason_codes` (induk `master` sudah ada). Haknya ikut
   matriks modul; modul baru perlu baris sendiri di matriks RBAC.
3. `pnpm db:reset`, lalu regenerasi `schema.ts`: `pnpm --filter @wms/db introspect` → salin
   `packages/db/.introspect/schema.ts` ke `packages/db/src/schema.ts` (pertahankan 2 baris komentar
   di atas), hapus folder `.introspect`. Catatan: default kolom berupa fungsi DB (mis.
   `product.code` → `next_product_code()`) ditulis introspect tanpa pembungkus `sql` — ubah manual
   menjadi ``.default(sql`next_product_code()`)``.

**Backend**

4. `packages/contracts/src/<fitur>.ts` — schema zod create/update/query + tipe DTO; export di `index.ts`.
5. `packages/application/src/ports/index.ts` — interface repository + daftarkan di `Repos`.
6. `packages/application/src/use-cases/<fitur>.ts` — tiap aksi: `uow.run` → `authorize(menu, aksi)`
   → aturan bisnis (`DomainError`) → tulis → `audit.log`. Export di `src/index.ts`.
7. `packages/infrastructure/src/repos/<fitur>.ts` — implementasi Drizzle; daftarkan di `uow.ts`.
8. Tes: unit di `packages/application/test` (repo palsu di `fakes.ts`) dan/atau integrasi di
   `packages/infrastructure/test/*.int.test.ts`.

**Frontend**

9. `apps/web/src/app/api/v1/<route>/route.ts` — `authed()` + `parseQuery/parseBody` + use-case.
10. `apps/web/src/config/app.config.ts` — tambah `leaf('/master/reason-codes')` (dan grup induk + ikon yang belum
    dipakai bila baru).
11. `apps/web/src/messages/{id,en}.json` — `nav.master_reason_codes`, teks fitur, `errors.<REASON>` baru.
12. `apps/web/src/features/<fitur>/` — `services/` (API + query keys) + `components/` (list/form).
13. `apps/web/src/app/(protected)/master/reason-codes/page.tsx` — `requirePageAccess('master_reason_codes')`
    - hak per aksi, dan judul tab dari `pageTitle('master_reason_codes')`.
14. Sesuaikan angka di tes: jumlah menu di `apps/web/test/menu-sync.test.ts`; versi schema & jumlah menu di
    `packages/db/test/migrate.int.test.ts`.
15. `pnpm quality` (tes `menu-sync` gagal bila katalog FE ≠ seed atau page lupa memanggil guard).

**Dokumen**

16. Perbarui `docs/status-implementasi.md` (menu, API, migrasi) dan centang `docs/roadmap.md`.

Tips: menu yang sudah terdaftar di katalog tapi page-nya belum dibuat otomatis menampilkan
"Belum tersedia" (tetap dijaga RBAC) — jadi Anda bisa menambah menu dulu, halaman menyusul.

## Deploy (satu server, Docker Compose)

```bash
git clone <repo> wms && cd wms
cp deploy/wms.env.example deploy/wms.env   # isi password DB & 2 rahasia acak (openssl rand ...)
docker compose -f deploy/docker-compose.yml --env-file deploy/wms.env up -d --build
```

- Urutan otomatis: `postgres` sehat → `migrate` (migrasi + seed idempoten, lalu keluar) → `web`.
- Web hanya terbuka di `127.0.0.1:3000` — publikasikan lewat reverse proxy ber-HTTPS
  (Caddy/nginx/Cloudflare Tunnel). Cookie sesi bertanda `Secure` → **butuh HTTPS**.
  Uji cepat di LAN tanpa HTTPS: set `WMS_BIND=0.0.0.0` dan `COOKIE_SECURE=false` (jangan di produksi).
- Cek: `curl localhost:3000/api/health` dan `/api/ready` (DB + versi schema).
- **Segera login sebagai `admin` & `staff` dan ganti password**; nonaktifkan `staff` bila tak dipakai.
- Upgrade: backup dulu, `git pull`, lalu ulangi perintah `up -d --build` (migrasi jalan otomatis).
- Data ada di dua volume yang harus di-backup bersama: `pgdata` (database) dan `uploads` (gambar produk).
- **Belum untuk data asli:** seed masih memasang stok & transaksi contoh `MOCK-*` di setiap deploy. Syarat sebelum
  dipakai sungguhan ada di `docs/roadmap.md` Tahap 0.
- Image siap-registry dibangun CI saat tag `v*` (`.github/workflows/release.yml`): target `web` & `migrate`.

## Database & migrasi

- `migrations/*.sql` = sumber kebenaran (forward-only). Setiap file diakhiri
  `INSERT INTO schema_migration(...)`; `/api/ready` memeriksa versi ada di rentang
  `SCHEMA_MIN_VERSION..SCHEMA_MAX_VERSION`.
- **Semua migrasi yang ada beku**: drizzle melewati perubahan pada migrasi yang sudah terpasang tanpa peringatan.
  Setiap perubahan schema = migrasi baru.
- Saat rilis ke server, catat checksum migrasi yang dirilis di `meta/checksums.json` (`parity.test.ts` memastikan tak
  berubah). Saat ini baru `0001` yang tercatat.
- `upgrade.int.test.ts` menguji DB versi lama → terbaru (meniru container `migrate` saat deploy ulang).
- `seed.sql` hanya menambah baris. Mengubah atau menghapus data yang sudah terpasang = migrasi (contoh: `0007`).
- Detail: `docs/migration-wms-baseline.md`.
- `audit_log` append-only (trigger menolak UPDATE/DELETE). User tidak pernah di-DELETE — nonaktifkan.
