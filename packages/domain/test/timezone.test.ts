import { describe, expect, it } from 'vitest';
import { assertIanaTimezone, isIanaTimezone } from '../src';

describe('timezone IANA', () => {
  it('menerima zona umum', () => {
    expect(() => assertIanaTimezone('Asia/Jakarta')).not.toThrow();
    expect(isIanaTimezone('UTC')).toBe(true);
  });
  it('menolak ID palsu', () => {
    expect(isIanaTimezone('Not/AZone')).toBe(false);
    expect(() => assertIanaTimezone('')).toThrow();
  });
});
