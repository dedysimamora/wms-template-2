import { z } from 'zod';
import { uuid } from './common';

/**
 * Kontrak Master Sites & Warehouses (`master_sites`) — FR-MD-4, FR-MD-11.
 * Site = pabrik; Warehouse = gudang (timezone IANA).
 */

const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, 'huruf besar/angka/_/-, 1–30 karakter');

export const siteCreate = z.object({
  code,
  name: z.string().trim().min(1, 'wajib diisi').max(120),
  address: z.string().trim().max(500).optional().nullable(),
});
export type SiteCreate = z.infer<typeof siteCreate>;

export const siteUpdate = z
  .object({
    name: z.string().trim().min(1, 'wajib diisi').max(120).optional(),
    address: z.string().trim().max(500).optional().nullable(),
  })
  .refine((v) => Object.keys(v).length > 0, 'tidak ada perubahan');
export type SiteUpdate = z.infer<typeof siteUpdate>;

export const warehouseCreate = z.object({
  site_id: uuid,
  code,
  name: z.string().trim().min(1, 'wajib diisi').max(120),
  timezone: z.string().trim().min(1, 'wajib diisi').max(40),
});
export type WarehouseCreate = z.infer<typeof warehouseCreate>;

export const warehouseUpdate = z
  .object({
    name: z.string().trim().min(1, 'wajib diisi').max(120).optional(),
    timezone: z.string().trim().min(1, 'wajib diisi').max(40).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'tidak ada perubahan');
export type WarehouseUpdate = z.infer<typeof warehouseUpdate>;

export type WarehouseDto = {
  id: string;
  site_id: string;
  code: string;
  name: string;
  timezone: string;
  /** 0 sampai master lokasi ada. */
  location_count: number;
  created_at: string;
};

export type SiteDto = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  warehouses: WarehouseDto[];
  created_at: string;
};

/** Lookup ringkas gudang (dropdown operasi nanti). */
export type WarehouseOptionDto = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  site: { id: string; code: string; name: string };
};
