/**
 * Validasi zona waktu IANA (FR-MD-11). Dipakai warehouse.timezone.
 * Engine yang tidak kenal zona → lempar (pemanggil map ke DomainError).
 */
export function assertIanaTimezone(tz: string): void {
  const value = tz.trim();
  if (!value) throw new Error('Zona waktu wajib diisi');
  try {
    // Intl menolak ID yang tidak dikenal (RangeError).
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
  } catch {
    throw new Error(`Zona waktu IANA tidak dikenal: ${value}`);
  }
}

export function isIanaTimezone(tz: string): boolean {
  try {
    assertIanaTimezone(tz);
    return true;
  } catch {
    return false;
  }
}
