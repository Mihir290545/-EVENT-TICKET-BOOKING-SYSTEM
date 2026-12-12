import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

export function LoadingState({ label = 'Curating experiences...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-forest border-t-terracotta" />
      <p className="text-sm font-medium tracking-wide text-forest-muted">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-forest/20 bg-ivory-50 px-6 py-14 text-center">
      <h3 className="font-display text-2xl font-semibold text-forest">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-forest-muted">
        {description}
      </p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-terracotta bg-terracotta/10 px-4 py-3 text-sm text-forest"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-dark" />
      <span>{message}</span>
    </div>
  );
}
