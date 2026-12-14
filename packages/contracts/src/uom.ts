import { z } from 'zod';
import { listQuery, uuid } from './common';

/**
 * Kontrak Master UOM (`master_uom`) — pola UI Odoo:
 * Type = reference | bigger | smaller + Ratio.
 * Penyimpanan DB tetap ratio_to_ref (1 UOM = N referensi); mapping di domain/use-case.
 */

const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9][A-Z0-9_-]{0,19}$/, 'huruf besar/angka/_/-, 1–20 karakter');

export const UOM_TYPES = ['reference', 'bigger', 'smaller'] as const;
export type UomType = (typeof UOM_TYPES)[number];

export const uomCategoryCreate = z.object({
  code,
  name: z.string().trim().min(1, 'wajib diisi').max(60),
});
export type UomCategoryCreate = z.infer<typeof uomCategoryCreate>;

export const uomCategoryUpdate = z
  .object({
    name: z.string().trim().min(1, 'wajib diisi').max(60).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'tidak ada perubahan');
export type UomCategoryUpdate = z.infer<typeof uomCategoryUpdate>;

export type UomCategoryUomTag = {
  id: string;
  code: string;
  name: string;
  is_reference: boolean;
  is_active: boolean;
};

export type UomCategoryDto = {
  id: string;
  code: string;
  name: string;
  uom_count: number;
  uoms: UomCategoryUomTag[];
  created_at: string;
};

export const uomCreate = z
  .object({
    /** Opsional — bila kosong, server generate dari `name` (UI Odoo tidak minta code). */
    code: code.optional(),
    name: z.string().trim().min(1, 'wajib diisi').max(60),
    category_id: uuid,
    uom_type: z.enum(UOM_TYPES),
    /**
     * Rasio gaya Odoo (bukan ratio_to_ref mentah).
     * bigger/smaller: wajib ≥ 1 (mis. Dozen=12, ml=1000). Koma/titik OK: `1,5`.
     */
    ratio: z.number().positive('rasio harus > 0'),
  })
  .superRefine((v, ctx) => {
    if (v.uom_type === 'reference' && v.ratio !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'satuan referensi wajib rasio 1',
        path: ['ratio'],
      });
    }
    if (v.uom_type !== 'reference' && !(v.ratio >= 1)) {
      ctx.addIssue({
        code: 'custom',
        message: 'ratio bigger/smaller wajib ≥ 1 (ml = Lebih kecil + 1000, bukan 0,001)',
        path: ['ratio'],
      });
    }
  });
export type UomCreate = z.infer<typeof uomCreate>;

export const uomUpdate = z
  .object({
    name: z.string().trim().min(1, 'wajib diisi').max(60).optional(),
    category_id: uuid.optional(),
    uom_type: z.enum(UOM_TYPES).optional(),
    ratio: z.number().positive('rasio harus > 0').optional(),
    is_active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'tidak ada perubahan')
  .superRefine((v, ctx) => {
    if (v.uom_type === 'reference' && v.ratio !== undefined && v.ratio !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'satuan referensi wajib rasio 1',
        path: ['ratio'],
      });
    }
    if (
      v.ratio !== undefined &&
      v.uom_type !== undefined &&
      v.uom_type !== 'reference' &&
      !(v.ratio >= 1)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'ratio bigger/smaller wajib ≥ 1 (ml = Lebih kecil + 1000, bukan 0,001)',
        path: ['ratio'],
      });
    }
  });
export type UomUpdate = z.infer<typeof uomUpdate>;

export const uomListQuery = listQuery.extend({
  category_id: uuid.optional(),
  active: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});
export type UomListQuery = z.infer<typeof uomListQuery>;

export type UomDto = {
  id: string;
  code: string;
  name: string;
  category: { id: string; code: string; name: string };
  /** Internal (untuk konversi). */
  ratio_to_ref: string;
  is_reference: boolean;
  /** Tampilan Odoo. */
  uom_type: UomType;
  ratio: string;
  is_active: boolean;
  used: boolean;
  created_at: string;
};

/** Lookup ringkas untuk dropdown produk. */
export type UomOptionDto = { code: string; name: string };

export const uomConvertInput = z
  .object({
    qty: z.coerce.number().finite(),
    from_uom_id: uuid.optional(),
    to_uom_id: uuid.optional(),
    from_code: z.string().trim().min(1).max(20).optional(),
    to_code: z.string().trim().min(1).max(20).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.from_uom_id && !v.from_code)
      ctx.addIssue({
        code: 'custom',
        message: 'from_uom_id atau from_code wajib',
        path: ['from_uom_id'],
      });
    if (!v.to_uom_id && !v.to_code)
      ctx.addIssue({
        code: 'custom',
        message: 'to_uom_id atau to_code wajib',
        path: ['to_uom_id'],
      });
  });
export type UomConvertInput = z.infer<typeof uomConvertInput>;

export type UomConvertResult = {
  qty: string;
  result: string;
  from: { id: string; code: string; name: string; ratio_to_ref: string };
  to: { id: string; code: string; name: string; ratio_to_ref: string };
  category: { id: string; code: string; name: string };
};

/** Bentuk tulis ke repo (sudah di-map dari Type+Ratio Odoo). */
export type UomWrite = {
  code: string;
  name: string;
  category_id: string;
  ratio_to_ref: number;
  is_reference: boolean;
};
