import type { ReactNode } from 'react';

type BadgeTone = 'forest' | 'terracotta' | 'sage' | 'neutral';

const TONE_MAP: Record<BadgeTone, string> = {
  forest: 'bg-forest text-ivory',
  terracotta: 'bg-terracotta/15 text-terracotta-dark border border-terracotta/30',
  sage: 'bg-sage text-forest border border-forest/15',
  neutral: 'bg-ivory-200 text-forest-muted border border-forest/10',
};

export function Badge({
  tone = 'sage',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
