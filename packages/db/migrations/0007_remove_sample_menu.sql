-- =============================================================
-- WMS v2 — migrasi 0007_remove_sample_menu
-- Target: PostgreSQL 14+ · forward-only (0001–0006 beku)
-- Isi: hapus menu contoh (`sample`, `sample_items`) dari instalasi yang sudah berjalan.
-- seed.sql hanya menambah baris (ON CONFLICT DO NOTHING), jadi penghapusan harus lewat migrasi.
-- Di DB baru tabel-tabel ini masih kosong → tidak ada yang berubah.
-- Tabel `sample_item` SENGAJA tidak di-drop agar data yang pernah diisi tidak ikut hilang.
-- =============================================================

-- Submenu dan hak akses (role_menu_access) ikut terhapus lewat ON DELETE CASCADE.
DELETE FROM menu WHERE code IN ('sample_items', 'sample');

DELETE FROM app_setting WHERE key = 'enable_sample_items';

-- Deskripsi bawaan STAFF menyebut Sample Items; yang sudah diubah pemilik dibiarkan.
UPDATE role
SET description = 'Pengguna biasa: operasi & lihat stok tanpa hak hapus; tanpa akses Master Data & Administration'
WHERE code = 'STAFF' AND description LIKE '%Sample Items%';

INSERT INTO schema_migration(version, description) VALUES ('0007', 'hapus menu contoh sample_items');
