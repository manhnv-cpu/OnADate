import type { ReactNode } from 'react';
import { useT } from '../i18n/i18n';

/** Shared frame of the placeholder feature panels; the owning phase replaces the body. */
export function Panel({ titleKey, className, children }: { titleKey: string; className?: string; children?: ReactNode }) {
  const t = useT();
  return (
    <section className={`panel ${className ?? ''}`.trim()} aria-label={t(titleKey)}>
      <h2>{t(titleKey)}</h2>
      {children}
    </section>
  );
}
