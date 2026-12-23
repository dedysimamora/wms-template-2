import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 md:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl leading-(--control-h) font-semibold tracking-tight">{title}</h1>
        {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 border-y border-border px-6 py-14 text-center">
      <Icon className="mb-2 size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium text-balance">{title}</p>
      {body && <p className="max-w-md text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Kode (Product ID, bin, LPN, no. dokumen): mono agar O/0 dan I/1 terbedakan, dan tidak pernah patah baris. */
export function CodeText({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[0.875em] font-medium tracking-tight whitespace-nowrap">
      {children}
    </span>
  );
}
