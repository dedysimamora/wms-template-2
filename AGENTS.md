# Levytech WMS (v2) — Panduan untuk Agen AI & Developer

Sumber tunggal aturan kerja di repo ini, untuk agen AI apa pun maupun manusia. `CLAUDE.md` hanya mengimpor
berkas ini, jadi ubah aturan **di sini**.

## Proyek ini apa

WMS (Warehouse Management System) single-tenant yang sedang **ditulis ulang bertahap, halaman demi halaman**, oleh
pemilik proyek yang ingin memahami seluruh kode. Implementasi lengkap sebelumnya ada di repo
`wms-template` (di mesin pemilik: `../wms-template`, termasuk invarian stok lengkap di `CLAUDE.md`-nya); skemanya berbeda,
jadi pakai sebagai pembanding, bukan untuk disalin mentah.

Sudah ada: fondasi (auth, RBAC, audit, design system, deploy), master data, serta alur stok manual dasar
(receipt → putaway, picking → delivery, transfer bin, stock on hand) untuk produk tanpa batch/serial. Belum ada: PO/SO,
reservasi, FEFO, batch/serial, adjustment, laporan, handheld, worker, ERP.

## Baca sebelum mengerjakan tugas

1. [`docs/status-implementasi.md`](docs/status-implementasi.md) — yang **benar-benar ada**, celah `G-*`, dan penyimpangan dari spesifikasi.
2. [`docs/roadmap.md`](docs/roadmap.md) — rencana, urutan, dan keputusan yang masih terbuka.
3. [`README.md`](README.md) — menjalankan, peta kode, checklist halaman baru, deploy.
4. [`docs/README.md`](docs/README.md) — peta semua dokumen. Buka hanya yang relevan dengan tugas.

> Dokumen `docs/*-wms-baseline.*` adalah **spesifikasi target**, dan sebagian adalah arsip repo lama. Keduanya sering
> menyebut tabel, skrip, atau path yang belum ada di sini. Cek kodenya sebelum menganggap sesuatu sudah ada.

## Cara bekerja

- Jangan menambah fitur yang tidak diminta, termasuk item roadmap. Saat diminta, satu halaman/fitur per langkah.
- Utamakan kode yang mudah dibaca dan dijelaskan. Salin pola acuan, jangan membuat pola baru.
- Bila spesifikasi target dan kode berbeda, lihat status §6.2. Bila belum tercatat di sana, tanyakan ke pemilik.
- Bahasa dokumen, komentar, dan pesan error: Indonesia. Nama kode: Inggris. Istilah ikut glossary (requirements §2).
- Pakai ID stabil dari docs (`FR-*`, `BR-*`, `AC-*`, `D-*`) bila relevan.

| Untuk menulis…             | Salin pola dari                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Halaman CRUD master        | `locations` di tiap lapisan (FE: `features/master-locations`)                                                      |
| Operasi stok multi-langkah | `receipts` (FE: `inbound-receipts` + `inbound-putaway`, komponen bersama di `features/shared`)                     |
| Upload file                | `products` (`FileStorage` + kompensasi bila transaksi gagal)                                                       |
| Lookup lintas menu         | `listBinOptions` di `use-cases/locations.ts`: `authorizeAnyView` + DTO ringkas, rute master dengan `?options=true` |

## Tech stack (terkunci)

Next.js 16 App Router fullstack (standalone) · TypeScript · PostgreSQL 14+ · Drizzle ORM (migrasi SQL forward-only,
`schema.ts` hasil introspeksi) · pnpm + Turborepo · zod · jose + argon2 · pino · Vitest + Testcontainers · next-intl ·
next-themes · TanStack Query · react-hook-form · Tailwind 4. Alasan: `docs/adr-tech-stack-wms-baseline.md`.

## Peta kode & aturan lapisan

| Paket                     | Isi                                                                | Aturan                                                                            |
| ------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `packages/domain`         | RBAC bitmask, `DomainError(code, reason)`, konversi UOM, timezone  | Tanpa dependensi                                                                  |
| `packages/contracts`      | zod schema + DTO, katalog `ERROR_REASONS`                          | Hanya zod                                                                         |
| `packages/application`    | Port (interface repo) + use-case                                   | Hanya domain + contracts                                                          |
| `packages/infrastructure` | Repo Drizzle, UnitOfWork, argon2/jose, storage, `createContainer`  | Tanpa Next/React                                                                  |
| `packages/db`             | `migrations/*.sql`, `seed/seed.sql`, `src/schema.ts`               | SQL = sumber kebenaran; `schema.ts` digenerate                                    |
| `packages/config`         | Validasi environment                                               | Hanya zod                                                                         |
| `apps/web`                | Next.js adapter: pages, `/api/v1`, features, design system         | Tiap `page.tsx` terlindung wajib `requirePageAccess` (tes), kecuali Beranda (`/`) |
| `deploy/`                 | `docker-compose.yml` (postgres → migrate → web), `wms.env.example` | `deploy/*.env` tak di-commit                                                      |

Arah dependensi (ditegakkan ESLint): `domain` ← `contracts` ← `application` ← `infrastructure` ← `apps/web`.

## Perintah

| Perintah                          | Fungsi                                                                 |
| --------------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`                        | Web di `localhost:3000`                                                |
| `pnpm db:up` · `pnpm db:reset`    | Postgres dev di port **5433** · **hapus** DB dev lalu migrate + seed   |
| `pnpm quality`                    | format + lint + type-check + test + build. Wajib hijau sebelum selesai |
| `pnpm test:integration`           | Uji dengan Postgres nyata (Docker harus jalan)                         |
| `pnpm --filter @wms/<paket> test` | Tes satu paket (`domain`, `application`, `db`, `web`, …)               |
| `bash scripts/smoke.sh`           | Uji HTTP auth + RBAC ke server yang berjalan (DB seed segar)           |

Quality gate **hijau** per 14-12-2026 (status §7), jadi kegagalan baru berasal dari perubahan Anda.

User seed: `admin` (ADMIN) dan `staff` (STAFF), password awal `ChangeMe123!` (wajib diganti saat login pertama).

## Invarian (wajib dipertahankan)

1. **RBAC deny-by-default, ditegakkan server-side di setiap use-case** (`authorize(r, actor, menuCode, aksi)` di
   dalam `uow.run`), hanya untuk user ACTIVE. UI menyembunyikan tombol hanya sebagai kenyamanan.
2. **Menu = katalog statis FE** (`app.config.ts`) == `menu.code` di seed (dijaga `test/menu-sync.test.ts`);
   `menu.code` = route dengan `/`,`-` → `_`. Guard RBAC di tiap `page.tsx`, bukan di layout. Ikon tiap menu
   induk wajib berbeda (tes). Beranda (`HOME`) bukan menu DB: cukup sesi, angkanya dari API yang memeriksa RBAC.
3. **Satu aksi = satu transaksi** (`uow.run`); audit_log ditulis di transaksi yang sama; `audit_log` immutable.
4. **Use-case tidak tahu HTTP/Next/Drizzle**; route handler tidak berisi aturan bisnis.
5. **Error** = `DomainError(code, reason)` → adapter HTTP memetakan ke status + envelope; reason baru = tambah di
   `ERROR_REASONS` + `errors.<reason>` di `messages/{id,en}.json`.
6. **Migrasi forward-only.** Semua migrasi yang ada (`0001`–`0007`) beku: jangan diedit, drizzle melewati perubahannya
   diam-diam. Perubahan schema = file baru (berikutnya `0008`) + entri journal + naikkan `SCHEMA_MAX_VERSION`.
7. **Waktu disimpan UTC**; rahasia & TTL di env (bukan DB); branding di `apps/web/brands/` (bukan DB).
8. **Stok hanya berubah lewat confirm operasi**, atomik: `quant` (stok saat ini) dan `stock_move` (ledger) ditulis di
   transaksi yang sama. Jangan mengubah `quant` dari tempat lain. LPN hanya ikut bila utuh (`planHus`, D-19/D-30).
9. **Qty stok selalu base UOM** = UOM produk, termasuk `stock_move.uom_id` (`ledgerUomId`). UOM transaksi hanya ada di
   `operation_line`.
10. **Urutan kunci:** baris `operation` (`FOR UPDATE`) dulu, baru `quant`. Cek ulang status & stok setelah terkunci.
    Protokol lengkap saat reservasi dibuat: behavioral A-5.

## Jebakan

- `SCHEMA_MAX_VERSION` ada di **empat** tempat: `packages/config/src/index.ts`, `deploy/docker-compose.yml`,
  `.env.example`, dan `.env` lokal. `.env` yang tertinggal membuat `/api/ready` gagal.
- Menambah menu atau migrasi mengubah angka yang ditulis di `apps/web/test/menu-sync.test.ts` (jumlah menu) dan
  `packages/db/test/migrate.int.test.ts` (versi & jumlah baris seed).
- Setiap migrasi wajib ditutup dengan `INSERT INTO schema_migration(version, description) VALUES ('000N', '…');`
- `when` di `_journal.json` harus lebih besar dari entri sebelumnya. Nilai yang ada sudah berupa tanggal masa depan,
  jadi jangan memakai waktu sekarang.
- `seed.sql` hanya **menambah** baris (`ON CONFLICT DO NOTHING`) dan jalan di setiap deploy. Mengubah atau menghapus
  data yang sudah terpasang = migrasi. Mockup `MOCK-*` ada di seed hanya selama server masih untuk uji coba (status §5).
- Semua repo dalam satu `uow.run` berbagi satu koneksi: jalankan query berurutan, jangan `Promise.all`.
- `pnpm dev` terus memuat ulang halaman? Cache dev basi: hentikan server, hapus `apps/web/.next/dev`, jalankan lagi.
- Jangan memanggil `setState` langsung di `useEffect` (ditolak lint): hitung saat render, atau pasang `key` agar form terisi
  ulang (contoh: `SiteForm` di `features/master-sites`).
- Pilihan layar yang perlu tahan refresh/Back (dokumen atau detail yang dibuka) memakai `useUrlParam` (`lib/url-param.ts`),
  bukan `useState`.
- Status, jumlah, dan kode selalu lewat `StatusBadge` (teks dari `status.*`), `Qty`, dan `CodeText` di `components/blocks`,
  bukan teks polos. Input qty menolak bentuk ribuan seperti `1.500` (`looksLikeThousands`), karena terbaca 1,5.
- Tambah data = tombol di `PageHeader` yang membuka `FormPanel` + `Field` + `FormActions` (`features/shared/panel.tsx`), bukan
  form di bawah tabel. Placeholder bukan pengganti label; isian di filter atau sel tabel wajib `aria-label`.
- Satu tombol primer per panel: aksi yang memajukan pekerjaan (di dokumen: `DocumentAction`). Tombol lain `secondary`/`ghost`.
  Dialog hapus selalu `variant: 'destructive'` dengan `confirmLabel` yang menyebut aksinya.
- Gaya visual datar (frontend §4.6): pisahkan bagian dengan garis, bukan kartu berkotak atau bayangan. `shadow-popover` hanya untuk
  menu, dialog, dan laci.
- Tabel menyesuaikan **lebar tabelnya**, bukan layar (`tableFrame` = container query): kolom sekunder `hidden @xl:table-cell`, isinya
  ditulis ulang di bawah kolom utama dengan `NarrowLine`. Jangan memakai `min-w-*` atau `sm:`/`md:` di kolom.
- Scan baris dokumen hanya lewat `AddLineForm`: kode diantrekan, yang gagal tertulis sampai ditutup. Jangan mematikan tombol submitnya,
  karena Enter dari scanner ikut mati.
- Komponen memakai token warna semantik; warna literal, palet Tailwind (`teal-700`), dan `bg-muted`/`bg-card` ditolak lint.

## Definisi selesai

1. Kode mengikuti lapisan & invarian di atas; teks UI ada di `id.json` **dan** `en.json`.
2. Ada tes use-case (sukses, RBAC ditolak, aturan bisnis). Perubahan SQL stok juga butuh uji integrasi.
3. `pnpm quality` hijau. Sebutkan terus terang pengujian yang tidak dijalankan.
4. Perubahan yang terlihat di UI sudah dicoba di browser.
5. **Dokumen ikut diperbarui di perubahan yang sama:** `docs/status-implementasi.md` (fitur, API, migrasi, celah),
   centang `docs/roadmap.md`, dan `AGENTS.md`/`README.md` bila aturan, perintah, atau cara deploy berubah.
