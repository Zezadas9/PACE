/**
 * The scrolling surface for one route.
 *
 * Remounted per route, which is what replays the entry transition. `stagger`
 * is removed after the first frame so a later re-render does not re-animate a
 * list the user is already reading.
 */

import { useEffect, useState, type ReactElement, type ReactNode } from 'react';

export function Screen({ children }: { children: ReactNode }): ReactElement {
  const [staggered, setStaggered] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setStaggered(false), 600);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <>
      <div className="screen" data-state="entering" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}>
        <div className={`stack stack-8${staggered ? ' stagger' : ''}`}>{children}</div>
      </div>
      {/* Nas apps, o que se desliza passa por baixo das horas do telemóvel. */}
      <div className="status-shade" data-on={scrolled} aria-hidden="true" />
    </>
  );
}
