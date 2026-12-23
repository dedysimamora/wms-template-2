import type { ReactNode } from 'react';
import { AppSidebar, Breadcrumb, SidebarBrand } from '@/components/layout/app-sidebar';
import { MobileNav } from '@/components/layout/mobile-nav';
import { UserMenu } from '@/components/layout/user-menu';
import { HOME } from '@/config/app.config';
import { buildAuthorizedNavigation } from '@/lib/authz/navigation';
import { requireSession } from '@/server/guards';

/**
 * Layout HANYA memeriksa sesi + merender shell (frontend §6.1). Guard RBAC ada di tiap page
 * (requirePageAccess) karena layout tidak di-render ulang saat soft navigation.
 *
 * Shell datar (frontend §4.6): sidebar dan konten hanya dipisah satu garis. Di layar ≥ md konten
 * menjadi wadah scroll sendiri dengan header lengket di dalamnya.
 */
export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const s = await requireSession();
  const nav = [HOME, ...buildAuthorizedNavigation(s.permissions)];
  return (
    <div className="min-h-dvh bg-background md:grid md:h-dvh md:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="hidden border-r border-border md:flex md:h-dvh md:flex-col">
        <SidebarBrand />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <AppSidebar items={nav} />
        </div>
      </aside>
      <div className="flex min-h-dvh min-w-0 flex-col bg-surface-1 md:h-dvh md:min-h-0 md:overflow-y-auto">
        <header className="sticky top-0 z-(--z-dropdown) flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface-1 px-4 md:px-8">
          <MobileNav items={nav} />
          <Breadcrumb items={nav} />
          <div className="ml-auto">
            <UserMenu name={s.user.full_name ?? s.user.username} roles={s.roles} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[100rem] flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
