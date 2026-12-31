/** Page chrome shared by the secondary tabs. */

import type { ReactElement } from 'react';
import { BrandIcon, type BrandIconName } from './BrandIcon';
import { SectionHeader } from './primitives';
import { t } from '../i18n';

export function PageHeader({
  eyebrow, title, subtitle, art,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  /** O ícone da área, em grande. */
  art?: BrandIconName;
}): ReactElement {
  return (
    <header className="page-head">
      <div className="grow">
        <p className="t-eyebrow">{eyebrow}</p>
        <h1 className="t-title">{title}</h1>
        {subtitle ? (
          <p className="muted" style={{ marginTop: '0.35rem' }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {art ? <BrandIcon name={art} size={88} className="page-head-art" /> : null}
    </header>
  );
}

/**
 * The "next phase" note. A quiet screen should read as deliberate, not broken —
 * saying what is coming is the difference.
 */
export function Upcoming({ items }: { items: string[] }): ReactElement {
  return (
    <section>
      <SectionHeader title={t('Em breve')} />
      <div className="preview-list">
        {items.map((item) => (
          <div key={item} className="preview-item">
            <span className="dot" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
