/**
 * O teu mês, contado como uma story.
 *
 * Um toque avança, outro à esquerda volta atrás, e manter o dedo pára. Quem pede
 * menos movimento no telemóvel passa as páginas à mão: nada anda sozinho.
 */

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import * as format from '../../core/utils/format';
import { markMonthSeen, monthStory } from '../../services/month';
import type { MonthRecap } from '../../domain/month';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { BrandIcon } from '../../ui/BrandIcon';
import { Icon } from '../../ui/Icon';
import { Button } from '../../ui/primitives';
import { useCountUp } from '../../ui/useCountUp';
import { monthCard, type ShareCard } from '../share/card';
import { ShareSheet } from '../share/ShareSheet';
import { MonthDots } from './MonthDots';
import { monthName, monthPages, monthTotals, type MonthPage } from './pages';
import { t, tx } from '../../i18n';

/** Um dedo parado mais do que isto está a ler, e não a pedir a página seguinte. */
const HOLD_MS = 260;

const calm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function MonthScreen(): ReactElement {
  const { month = '' } = useParams();
  const { repos } = useApp();
  const story = useMemo(
    () => (/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? monthStory(repos, `${month}-01`) : null),
    [repos, month],
  );
  if (!story) return <Navigate to="/conquistas" replace />;
  return <Story key={month} recap={story.recap} previous={story.previous} />;
}

function Story({ recap, previous }: { recap: MonthRecap; previous: MonthRecap }): ReactElement {
  const { repos } = useApp();
  const { distanceUnit } = usePreferences();
  const navigate = useNavigate();
  const pages = useMemo(() => monthPages(recap, previous, distanceUnit), [recap, previous, distanceUnit]);
  const total = pages.length + 1;

  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [share, setShare] = useState<ShareCard | null>(null);
  const [still] = useState(calm);
  const pressedAt = useRef(0);
  const last = at === total - 1;
  const page = pages[at];

  useEffect(() => { markMonthSeen(repos, recap.month); }, [repos, recap.month]);

  const move = (by: number): void => setAt((now) => Math.min(total - 1, Math.max(0, now + by)));
  const close = (): void => {
    // Quem abriu a aplicação já aqui não tem para onde voltar.
    if (window.history.state?.idx > 0) void navigate(-1);
    else void navigate('/conquistas', { replace: true });
  };

  const keys = useRef({ move, close, open: share !== null });
  keys.current = { move, close, open: share !== null };
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (keys.current.open) return;
      if (event.key === 'Escape') keys.current.close();
      if (event.key === 'ArrowRight') keys.current.move(1);
      if (event.key === 'ArrowLeft') keys.current.move(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const press = {
    onPointerDown: () => { pressedAt.current = performance.now(); setHeld(true); },
    onPointerUp: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
  };
  /** O teclado e os leitores de ecrã não premem: carregam, e isso avança sempre. */
  const step = (by: number) => (): void => {
    const heldFor = pressedAt.current ? performance.now() - pressedAt.current : 0;
    pressedAt.current = 0;
    if (heldFor < HOLD_MS) move(by);
  };

  return (
    <>
      <div
        className="story" data-tone={page?.tone ?? 'orange'} data-held={String(held || share !== null)}
        role="group" aria-roledescription="story" aria-label={t('O teu {0}', monthName(recap))}
      >
        <div className="story-bars" aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <i key={index} data-state={index < at || (index === at && (last || still)) ? 'done' : index === at ? 'now' : 'next'}>
              {index === at && !last && !still ? <b key={at} onAnimationEnd={() => move(1)} /> : null}
            </i>
          ))}
        </div>
        <button type="button" className="story-close" aria-label={t('Fechar')} onClick={close}><Icon name="close" /></button>

        {last ? null : (
          <>
            <button type="button" className="story-back" aria-label={t('Página anterior')} onClick={step(-1)} {...press} />
            <button type="button" className="story-next" aria-label={t('Página seguinte')} onClick={step(1)} {...press} />
          </>
        )}

        <div className="story-live" aria-live="polite">
          <div className="story-page" key={at}>
            {page ? <Page page={page} recap={recap} /> : (
              <Ending
                recap={recap}
                totals={monthTotals(recap, distanceUnit)}
                onShare={() => setShare(monthCard(recap, distanceUnit))}
                onAgain={() => setAt(0)}
                onClose={close}
              />
            )}
          </div>
        </div>
      </div>
      {share ? <ShareSheet card={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

function Page({ page, recap }: { page: MonthPage; recap: MonthRecap }): ReactElement {
  return (
    <>
      <p className="story-eyebrow">{page.eyebrow}</p>
      <div className="story-art">
        {page.art ? <BrandIcon name={page.art} size={176} className="own-flame" /> : <MonthDots recap={recap} />}
      </div>
      <h1 className="story-big" data-words={String(typeof page.big === 'string')}>
        {typeof page.big === 'number' ? <Counter value={page.big} places={page.places ?? 0} /> : page.big}
        {page.unit ? <small>{page.unit}</small> : null}
      </h1>
      {page.line ? <p className="story-line">{page.line}</p> : null}
      {page.extras.map((extra) => <p className="story-extra" key={extra}>{extra}</p>)}
    </>
  );
}

/** O número sobe até ao valor. Um leitor de ecrã ouve só o valor. */
function Counter({ value, places }: { value: number; places: number }): ReactElement {
  const shown = useCountUp(value, 900);
  return (
    <>
      <span aria-hidden="true">{format.number(shown, places)}</span>
      <span className="visually-hidden">{format.number(value, places)}</span>
    </>
  );
}

function Ending({ recap, totals, onShare, onAgain, onClose }: {
  recap: MonthRecap;
  totals: Array<{ value: string; label: string }>;
  onShare: () => void;
  onAgain: () => void;
  onClose: () => void;
}): ReactElement {
  return (
    <>
      <p className="story-eyebrow">{recap.over ? t('E foi assim') : t('Até agora')}</p>
      <h1 className="story-big" data-words="true">{tx('O teu {0}', monthName(recap))}</h1>
      <dl className="story-totals">
        {totals.map((item) => (
          <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>
        ))}
      </dl>
      <div className="story-actions">
        <Button variant="primary" block icon="upload" label={t('Partilhar')} onClick={onShare} />
        <div>
          <Button variant="ghost" label={t('Ver outra vez')} onClick={onAgain} />
          <Button variant="ghost" label={t('Fechar')} onClick={onClose} />
        </div>
      </div>
    </>
  );
}
