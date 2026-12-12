import { useState } from 'react';
import type { EventCategory } from '@vyora/shared';

const CATEGORY_GRADIENTS: Record<EventCategory, string> = {
  CONCERT: 'from-forest via-forest-light to-terracotta/70',
  CONFERENCE: 'from-forest-dark via-forest to-sage-dark',
  SPORTS: 'from-forest via-forest-muted to-terracotta',
  THEATRE: 'from-terracotta-dark via-forest to-forest-dark',
  WORKSHOP: 'from-sage-dark via-forest-light to-forest',
  FESTIVAL: 'from-terracotta via-terracotta-dark to-forest',
  OTHER: 'from-forest-light via-forest to-sage-dark',
};

export function EventImage({
  src,
  alt,
  category,
  className = '',
}: {
  src?: string | null;
  alt: string;
  category: EventCategory;
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative flex items-end overflow-hidden bg-gradient-to-br text-ivory ${CATEGORY_GRADIENTS[category]} ${className}`}
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full border border-ivory/15" />
      <div className="pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full border border-ivory/10" />
      <span className="pointer-events-none p-5 font-display text-lg italic tracking-wide text-ivory/85">
        VYORA · {category}
      </span>

      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="eager"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}
    </div>
  );
}
