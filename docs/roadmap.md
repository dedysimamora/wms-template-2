# Roadmap — WMS v2

**Yang dikerjakan berikutnya, urutannya, dan rujukan spesifikasinya.**

Disusun: 14 Desember 2026, dari milestone M0–M5 ([`test-delivery-plan`](test-delivery-plan-wms-baseline.md) §12) dikurangi
yang sudah ada di [`status-implementasi.md`](status-implementasi.md).

> **Urutan di sini adalah usulan**, bukan keputusan terkunci; pemilik proyek yang menentukan apa yang dikerjakan.
> Agen AI: jangan mengerjakan item roadmap tanpa diminta. Saat diminta, satu halaman/fitur per langkah.
> Dokumen **hidup**: centang item di perubahan yang sama dengan kodenya.

---

## Cara memakai

1. Pilih satu item, baca rujukannya, lalu cek penyimpangan terkait di `status-implementasi.md` §6.2.
2. Bandingkan dengan repo lama `../wms-template` bila tersedia. Itu implementasi lengkap, tetapi skemanya berbeda.
3. Ikuti checklist "Cara menambah halaman baru" di [`README.md`](../README.md) root.
4. Selesai = kriteria "Definisi selesai" di [`AGENTS.md`](../AGENTS.md) terpenuhi, termasuk memperbarui dokumen.

## Tahap 0 — Rapikan yang sudah ada

Sebaiknya sebelum fitur baru, karena semua modul stok berikutnya menumpuk di atas kode ini.

- [x] Hijaukan quality gate: format, lint, type-check, `parity.test.ts` (14-12-2026)
- [x] Jalankan `pnpm test:integration` dan `scripts/smoke.sh` (butuh Docker)
- [x] G-1 Lookup produk & bin yang boleh diakses role operasional (`findProductOption`, `listBinOptions`)
- [x] G-2 `stock_move.uom_id` = UOM produk
- [x] G-3 LPN yang diambil sebagian tidak ikut `SHIPPED`/pindah (behavioral D-19, D-30)
- [ ] G-4 Migrasi baru: trigger immutable & CHECK untuk `stock_move`
- [ ] G-6 Batal receipt (API + UI); tombol batal untuk delivery & transfer
- [ ] G-7 Lokasi "dipakai" ikut menghitung stok & operasi
- [ ] G-8 Uji integrasi receipt, delivery, transfer, termasuk confirm paralel
- [ ] G-9 Transisi ilegal → code `INVALID_TRANSITION` (409)

**Wajib sebelum server dipakai untuk data asli:**

- [ ] Pisahkan produk uji & mockup (`seed.sql` §10–11) dari seed produksi; bersihkan dari instalasi yang sudah terpasang
- [ ] Catat checksum semua migrasi yang dirilis di `meta/checksums.json` (sekarang hanya `0001`)
- [ ] Prosedur backup & restore untuk volume `pgdata` **dan** `uploads`

## Tahap 1 — Lengkapi master data & inbound (M0–M1)

- [ ] Products: ubah, hapus/nonaktifkan (FR-MD-1, FR-MD-8; API §3.1)
- [ ] Partners `/master/partners` (FR-MD-6) — tabel sudah ada; lalu pilih supplier/customer di receipt & delivery
- [ ] Packaging per produk (FR-MD-2, FR-MD-9) — **perlu keputusan**: cara menyatukannya dengan UOM gaya Odoo
- [ ] Reason Codes `/master/reason-codes` (FR-MD-10) — dipakai adjustment, QA, scrap
- [ ] Batches `/master/batches` (FR-MD-7), lalu receipt produk `BATCH` + tanggal kedaluwarsa (FR-IN-8)
- [ ] Receipt produk `SERIAL` (FR-IN-3)
- [ ] Purchase Orders `/inbound/orders` (FR-IN-1, FR-IN-4; `erp-integration`)
- [ ] Cetak label LPN (FR-IN-5; `labeling`)

## Tahap 2 — Reservasi & internal (M2)

- [ ] Reservasi stok `stock_reservation` + protokol kunci (behavioral A-2, A-3, A-5) — menutup G-5; fondasi Tahap 3
- [ ] Stock Adjustment `/inventory/adjustment` (FR-INV-5; behavioral §5.8)
- [ ] Transfer antar gudang via `IN-TRANSIT` (FR-INT-2; behavioral §5.4)
- [ ] Quarantine / QA `/internal/quarantine` (FR-INT-5; behavioral §5.6)
- [ ] Carton Break `/internal/carton-break` (FR-INT-3, FR-INT-4; behavioral §5.5) — butuh karton & packaging

## Tahap 3 — Outbound lengkap (M3)

- [ ] Sales Orders `/outbound/orders` + pick list (FR-OUT-1, FR-OUT-2, FR-OUT-10)
- [ ] FEFO, kedaluwarsa, sisa umur simpan (FR-OUT-5, FR-OUT-6; behavioral A-1)
- [ ] Staging → dock → confirm, surat jalan (FR-OUT-7, FR-OUT-11)
- [ ] Scrap / Issue + approval `/outbound/scrap`, `/outbound/scrap-approval` (FR-OUT-9)
- [ ] Handheld PWA `/hh` + flow steps (`handheld-pwa`, `flow-steps`) — perlu endpoint operasi generik & `Idempotency-Key`

## Tahap 4 — Visibilitas & administrasi (M4)

- [ ] Handling Units, Traceability Lookup (FR-INV-3, FR-INV-4)
- [ ] Reports: stok, ledger, traceability (API §10)
- [ ] Audit Log, Roles, Access Control (API §11)
- [ ] App Settings & Operation Types (API §9; `configuration`)
- [ ] Dashboard KPI (`dashboard`, API §11.6). Beranda sederhana berisi hitungan antrean sudah ada di `/`

## Tahap 5 — Integrasi & kesiapan produksi (M5)

- [ ] Worker + outbox callback ERP, API key, Integration Events (`erp-integration`)
- [ ] Cek integritas stok (quant ↔ ledger), rekonsiliasi order
- [ ] Uji beban, e2e browser, latihan restore, UAT

## Ditunda

Fase 2 (`SC-1`..`SC-10`) ada di [`requirements`](requirements-wms-baseline.md) §4.2, misalnya wave picking, kapasitas bin,
GS1, dan handheld offline. Jangan dikerjakan tanpa keputusan pemilik.

## Keputusan yang masih terbuka

| #   | Pertanyaan                                                                                                  | Memengaruhi |
| --- | ----------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | UOM gaya Odoo (kategori + rasio) dan `product_packaging` (spesifikasi §3): digabung atau salah satu?        | Tahap 1, 2  |
| 2   | Produk tetap memakai `traceability` tunggal, atau flag `use_batch`/`use_expiry`/`use_serial` sesuai target? | Tahap 1     |
| 3   | Tetap route per menu, atau pindah ke `/operations/{id}/*` generik?                                          | Tahap 2, 3  |
| 4   | Hak INV_CONTROLLER & AUDITOR mengikuti seed sekarang atau spesifikasi §9.1?                                 | RBAC        |

Setelah diputuskan, catat jawabannya di sini beserta tanggalnya, lalu perbarui `status-implementasi.md` §6.2.
