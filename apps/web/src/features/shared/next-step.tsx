import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

/**
 * Langkah berikutnya di menu lain. User tanpa akses ke menu itu hanya melihat keterangannya, supaya
 * tombolnya tidak berujung di "Akses ditolak".
 */
export function NextStep({
  hint,
  label,
  href,
  allowed,
}: {
  hint: string;
  label: string;
  href: string;
  allowed: boolean;
}) {
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted-foreground">{hint}</p>
      {allowed && (
        <Link href={href} className={buttonVariants()}>
          {label}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
