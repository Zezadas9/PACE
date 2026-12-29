/** As playlists que já vêm com a PACE, em cartões. */

import type { ReactElement } from 'react';
import { READY_PLAYLISTS, readyLink } from '../../domain/music';
import { Icon } from '../../ui/Icon';

export function ReadyPlaylists({ selected, onPick }: {
  /** O link da que está escolhida, se alguma. */
  selected: string | null;
  onPick: (link: string, title: string) => void;
}): ReactElement {
  return (
    <div className="ready-lists" role="group" aria-label="Playlists prontas">
      {READY_PLAYLISTS.map((list) => {
        const link = readyLink(list);
        return (
          <button
            key={list.id} type="button" className="ready-list" data-mood={list.mood}
            aria-pressed={selected === link}
            onClick={() => onPick(link, list.title)}
          >
            <span className="ready-mood">{list.mood}</span>
            <span className="ready-title">{list.title}</span>
            {selected === link ? <Icon name="check" size={18} /> : null}
          </button>
        );
      })}
    </div>
  );
}
