import { describe, expect, it } from 'vitest';
import {
  can,
  DomainError,
  menuCodeFromRoute,
  mergeMenuAccess,
  toBitmask,
  toPermissionMap,
} from '../src';

const none = { view: false, create: false, edit: false, delete: false };

describe('rbac', () => {
  it('deny-by-default & bitmask', () => {
    expect(toBitmask({ view: true, create: false, edit: true, delete: false })).toBe(5);
    const map = toPermissionMap({ inventory_stock: { ...none, view: true }, admin_users: none });
    expect(map).toEqual({ inventory_stock: 1 }); // baris all-false tidak dikirim
    expect(can(map, 'inventory_stock', 'view')).toBe(true);
    expect(can(map, 'inventory_stock', 'delete')).toBe(false);
    expect(can(map, 'admin_users', 'view')).toBe(false);
    expect(can(null, 'inventory_stock', 'view')).toBe(false);
  });

  it('union multi-role', () => {
    const merged = mergeMenuAccess([
      { menuCode: 'inventory_stock', ...none, view: true },
      { menuCode: 'inventory_stock', ...none, delete: true },
    ]);
    expect(merged.inventory_stock).toEqual({
      view: true,
      create: false,
      edit: false,
      delete: true,
    });
  });

  it('konvensi kode menu dari route', () => {
    expect(menuCodeFromRoute('/admin/users')).toBe('admin_users');
    expect(menuCodeFromRoute('/inventory/stock')).toBe('inventory_stock');
    expect(menuCodeFromRoute('/master/reason-codes')).toBe('master_reason_codes');
  });
});

describe('DomainError', () => {
  it('memetakan code → HTTP status', () => {
    expect(new DomainError('FORBIDDEN').httpStatus).toBe(403);
    expect(new DomainError('CONFLICT', 'CODE_TAKEN').reason).toBe('CODE_TAKEN');
  });
});
