import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUrlParam, withParam } from '@/lib/url-param';

const nav = vi.hoisted(() => ({ pathname: '/inbound/receipts', search: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

describe('withParam', () => {
  it('mengubah satu parameter tanpa menghapus yang lain', () => {
    expect(withParam('?status=DRAFT', 'doc', 'a1')).toBe('?status=DRAFT&doc=a1');
    expect(withParam('?status=DRAFT&doc=a1', 'doc', null)).toBe('?status=DRAFT');
    expect(withParam('?doc=a1', 'doc', null)).toBe('');
  });
});

describe('useUrlParam', () => {
  const pushState = vi.fn();
  const at = (pathname: string, search: string) =>
    vi.stubGlobal('window', { location: { pathname, search }, history: { pushState } });
  beforeEach(() => pushState.mockReset());

  it('membaca dari URL dan menulis ke riwayat browser', () => {
    nav.search = '?doc=a1';
    at('/inbound/receipts', '?doc=a1');
    const [value, set] = useUrlParam('doc');
    expect(value).toBe('a1');
    set('b2');
    expect(pushState).toHaveBeenCalledExactlyOnceWith(null, '', '/inbound/receipts?doc=b2');
  });
  it('nilai yang sama tidak menambah riwayat', () => {
    at('/inbound/receipts', '?doc=a1');
    useUrlParam('doc')[1]('a1');
    expect(pushState).not.toHaveBeenCalled();
  });
  it('respons terlambat tidak mengubah URL halaman lain', () => {
    at('/outbound/picking', '');
    useUrlParam('doc')[1]('a1');
    expect(pushState).not.toHaveBeenCalled();
  });
});
