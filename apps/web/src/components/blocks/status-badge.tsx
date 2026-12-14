import {
  CircleDashed,
  CircleDot,
  CircleX,
  Loader,
  Lock,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * StatusBadge (frontend §4.1, §4.4). Keadaan normal (`quiet`) cukup teks redup, supaya yang butuh
 * perhatian menonjol; sisanya teks + ikon + warna, tidak pernah hanya warna.
 */
type Tone = 'warning' | 'danger' | 'info' | 'neutral';
const TONE: Record<Tone, string> = {
  warning: 'bg-warning-bg text-warning-fg border-warning-border',
  danger: 'bg-danger-bg text-danger-fg border-danger-border',
  info: 'bg-info-bg text-info-fg border-info-border',
  neutral: 'bg-neutral-bg text-neutral-fg border-neutral-border',
};
/**
 * Status → nada warna + ikon (frontend §4.1). Status baru: tambah di sini dan `status.<KODE>` di
 * messages (dijaga tes).
 */
export const STATUS_STYLE: Record<string, { tone: 'quiet' } | { tone: Tone; icon: LucideIcon }> = {
  ACTIVE: { tone: 'quiet' },
  INACTIVE: { tone: 'neutral', icon: CircleDashed },
  LOCKED: { tone: 'warning', icon: Lock },
  // dokumen operasi
  DRAFT: { tone: 'neutral', icon: CircleDashed },
  READY: { tone: 'neutral', icon: CircleDot },
  IN_PROGRESS: { tone: 'info', icon: Loader },
  DONE: { tone: 'quiet' },
  CANCELLED: { tone: 'danger', icon: CircleX },
  // stok
  AVAILABLE: { tone: 'quiet' },
  RESERVED: { tone: 'info', icon: Lock },
  QUARANTINE: { tone: 'warning', icon: ShieldAlert },
  DAMAGED: { tone: 'danger', icon: CircleX },
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const m = STATUS_STYLE[status] ?? { tone: 'neutral' as const, icon: CircleDot };
  if (m.tone === 'quiet')
    return (
      <span className={cn('text-sm whitespace-nowrap text-muted-foreground', className)}>
        {label ?? status}
      </span>
    );
  const Icon = m.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border border-transparent py-0.5 pr-2 pl-1.5 text-xs font-medium whitespace-nowrap hc:border-current',
        TONE[m.tone],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label ?? status}
    </span>
  );
}
