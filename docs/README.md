# Peta Dokumen

Tiga jenis dokumen dengan tingkat kepercayaan berbeda. **Cek jenisnya sebelum memakai isinya.**

| Jenis      | Arti                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Hidup**  | Menggambarkan repo ini sekarang. Diperbarui bersama kode                                                                 |
| **Target** | Desain WMS lengkap yang dituju. Banyak bagiannya belum ada, sebagian sengaja menyimpang                                  |
| **Arsip**  | Menggambarkan implementasi repo lama `wms-template`. Perintah, skrip, dan path di dalamnya umumnya **tidak ada** di sini |

Urutan bila isinya bertentangan: kode → dokumen hidup → target → arsip.

## Hidup — baca lebih dulu

| File                                               | Isi                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| [`../AGENTS.md`](../AGENTS.md)                     | Panduan kerja: aturan lapisan, invarian, jebakan, definisi selesai |
| [`../README.md`](../README.md)                     | Menjalankan, peta kode, checklist halaman baru, deploy             |
| [`status-implementasi.md`](status-implementasi.md) | Fitur, alur stok, API, dan schema yang ada; celah & penyimpangan   |
| [`roadmap.md`](roadmap.md)                         | Rencana berikutnya & keputusan yang masih terbuka                  |

## Target — spesifikasi

| Topik                                                   | File                                                                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Requirements, glossary kanonik (§2), business rule (§7) | [`requirements-wms-baseline.md`](requirements-wms-baseline.md)                                                             |
| Domain, ERD, RBAC, state machine, menu                  | [`spesifikasi-wms-baseline.md`](spesifikasi-wms-baseline.md)                                                               |
| Algoritma & sequence per operasi, protokol kunci        | [`behavioral-spec-wms-baseline.md`](behavioral-spec-wms-baseline.md)                                                       |
| REST API (envelope, error, endpoint)                    | [`api-design-wms-baseline.md`](api-design-wms-baseline.md)                                                                 |
| Schema, seed, validasi DDL                              | [`schema`](schema-wms-baseline.sql), [`seed`](seed-wms-baseline.sql), [`ddl-validation`](ddl-validation-wms-baseline.sql)  |
| Auth & sesi (sebagian besar sudah ada)                  | [`auth-session-wms-baseline.md`](auth-session-wms-baseline.md)                                                             |
| Frontend: tema, menu, guard (sebagian besar sudah ada)  | [`frontend-design-wms-baseline.md`](frontend-design-wms-baseline.md)                                                       |
| Keputusan tech stack (berlaku)                          | [`adr-tech-stack-wms-baseline.md`](adr-tech-stack-wms-baseline.md)                                                         |
| Kebijakan migrasi (berlaku, baca catatan di awal file)  | [`migration-wms-baseline.md`](migration-wms-baseline.md)                                                                   |
| Feature flag & profil industri                          | [`configuration-wms-baseline.md`](configuration-wms-baseline.md)                                                           |
| Handheld & langkah scan                                 | [`handheld-pwa-wms-baseline.md`](handheld-pwa-wms-baseline.md), [`flow-steps-wms-baseline.md`](flow-steps-wms-baseline.md) |
| Label & barcode                                         | [`labeling-wms-baseline.md`](labeling-wms-baseline.md)                                                                     |
| Integrasi ERP                                           | [`erp-integration-wms-baseline.md`](erp-integration-wms-baseline.md)                                                       |
| Strategi uji & milestone M0–M5                          | [`test-delivery-plan-wms-baseline.md`](test-delivery-plan-wms-baseline.md)                                                 |

## Arsip — implementasi repo lama

Berguna sebagai contoh keputusan desain saat menulis ulang modul yang sama. Status "selesai" di dalamnya bukan status repo ini.

| File                                                                                   | Isi                                            |
| -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| [`m1-inbound-wms-baseline.md`](m1-inbound-wms-baseline.md)                             | Inbound                                        |
| [`m2-internal-wms-baseline.md`](m2-internal-wms-baseline.md)                           | Internal                                       |
| [`m3-outbound-wms-baseline.md`](m3-outbound-wms-baseline.md)                           | Outbound                                       |
| [`m4-visibility-admin-wms-baseline.md`](m4-visibility-admin-wms-baseline.md)           | Visibilitas & administrasi                     |
| [`m5-integration-hardening-wms-baseline.md`](m5-integration-hardening-wms-baseline.md) | Integrasi & hardening                          |
| [`operations-runbook-wms-baseline.md`](operations-runbook-wms-baseline.md)             | Runbook operasi (deploy repo ini: README root) |
| [`panduan-deploy-mini-server.md`](panduan-deploy-mini-server.md)                       | Deploy + Cloudflare Tunnel repo lama           |
| [`panduan-uji-coba-wms.md`](panduan-uji-coba-wms.md)                                   | Uji coba seluruh fitur repo lama               |
| [`uat-wms-baseline.md`](uat-wms-baseline.md)                                           | Skrip UAT                                      |
