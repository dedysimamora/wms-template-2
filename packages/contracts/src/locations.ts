import { z } from 'zod';
import { listQuery, uuid } from './common';

/**
 * Kontrak Master Locations (`master_locations`) — FR-MD-5.
 * Lokasi sistem (is_system) read-only; fisik terikat warehouse.
 */

/** Tipe yang boleh dibuat user (operasional per gudang). */
export const PHYSICAL_LOCATION_TYPES = ['STOCK', 'STAGING', 'DOCK', 'QUARANTINE'] as const;
export type PhysicalLocationType = (typeof PHYSICAL_LOCATION_TYPES)[number];

export const LOCATION_TYPES = [
  ...PHYSICAL_LOCATION_TYPES,
  'SCRAP',
  'PRODUCTION',
  'IN_TRANSIT',
  'VIRTUAL_SUPPLIER',
  'VIRTUAL_CUSTOMER',
  'VIRTUAL_TRANSFORM',
  'INVENTORY_ADJUST',
] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9][A-Z0-9._-]{0,59}$/, 'huruf besar/angka/._-, 1–60 karakter');

export const locationCreate = z.object({
  warehouse_id: uuid,
  code,
  type: z.enum(PHYSICAL_LOCATION_TYPES),
  parent_id: uuid.optional().nullable(),
  is_usable: z.boolean().optional().default(true),
});
export type LocationCreate = z.infer<typeof locationCreate>;

export const locationUpdate = z
  .object({
    parent_id: uuid.optional().nullable(),
    is_usable: z.boolean().optional(),
    /** Tipe fisik boleh diubah selama belum dipakai (cek use-case). */
    type: z.enum(PHYSICAL_LOCATION_TYPES).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'tidak ada perubahan');
export type LocationUpdate = z.infer<typeof locationUpdate>;

export const locationListQuery = listQuery.extend({
  warehouse_id: uuid.optional(),
  type: z.enum(LOCATION_TYPES).optional(),
  is_usable: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  /** true = sertakan lokasi sistem global. */
  include_system: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? false : v === 'true')),
});
export type LocationListQuery = z.infer<typeof locationListQuery>;

export type LocationDto = {
  id: string;
  warehouse: { id: string; code: string; name: string } | null;
  code: string;
  parent_id: string | null;
  type: LocationType;
  is_system: boolean;
  is_usable: boolean;
  /** true bila punya anak atau (nanti) stok/operasi. */
  used: boolean;
  created_at: string;
};

/** GET /master/locations?options=true&warehouse_id= — bin yang bisa dipilih di layar operasi. */
export const binOptionQuery = z.object({ warehouse_id: uuid });
export type BinOptionQuery = z.infer<typeof binOptionQuery>;

export type BinOptionDto = { id: string; code: string };
