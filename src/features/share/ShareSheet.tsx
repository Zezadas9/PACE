/**
 * A folha de partilhar.
 *
 * A imagem é feita assim que a folha abre, e não ao carregar no botão: o iPhone
 * só abre o menu de partilha dentro do toque, e um toque que fica à espera de
 * um desenho já não conta como toque.
 */

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Art, FLAME_PALETTES, flameVars } from '../../ui/art';
import { Segmented } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import type { ShareCard } from './card';
import { drawShareCard, type ShareStyle } from './draw';
import { t } from '../../i18n';

const STYLES: ReadonlyArray<{ id: ShareStyle; label: string }> = [
  { id: 'noite', label: t('Noite') },
  { id: 'cor', label: t('Cor') },
  { id: 'claro', label: t('Claro') },
];

const FILENAME = 'pace.png';

export function ShareSheet({ card: initial, onClose }: {
  card: ShareCard;
  onClose: () => void;
}): ReactElement {
  const { platform } = useApp();
  const feedback = useFeedback();
  const { toast } = useUi();
  // O cartão fica como estava ao abrir: o ecrã por trás pode voltar a
  // calculá-lo a cada segundo, e a imagem não pode andar atrás dele.
  const [card] = useState(initial);
  const [style, setStyle] = useState<ShareStyle>('noite');
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const source = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    const svg = source.current?.querySelector('svg') ?? null;
    drawShareCard(card, style, svg).then((blob) => {
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch(() => { if (alive) setFailed(true); });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [card, style]);

  const send = (how: 'image' | 'save'): void => {
    if (!image) return;
    feedback.touch();
    void platform.share[how](image.blob, FILENAME).then((outcome) => {
      if (outcome === 'saved') toast(t('Imagem guardada.'));
      if (outcome === 'failed') toast(t('Não consegui abrir o menu de partilha. Tenta outra vez.'));
      if (outcome === 'shared' && how === 'image') onClose();
    });
  };

  return (
    <Sheet
      title={t('Partilhar')}
      onClose={onClose}
      footer={(
        <>
          <Button
            variant="outline" icon="download" label={t('Guardar')} disabled={!image}
            onClick={() => send('save')}
          />
          <Button variant="primary" icon="upload" label={t('Partilhar')} disabled={!image} onClick={() => send('image')} />
        </>
      )}
    >
      <div className="stack stack-4 share-body">
        <Segmented ariaLabel={t('Fundo da imagem')} value={style} options={STYLES} onChange={setStyle} />
        <div className="share-preview">
          {image ? <img src={image.url} alt={`${card.eyebrow}: ${card.big} ${card.unit ?? ''}`} /> : null}
          {failed ? <p className="t-sm muted">{t('Não consegui criar a imagem.')}</p> : null}
        </div>
        <p className="t-sm muted share-hint">
          {t('Para uma story, toca em Partilhar e escolhe o Instagram. Se ele não aparecer, guarda a imagem e junta-a à story a partir das fotografias.')}
        </p>
      </div>
      {/* O desenho de onde a imagem é tirada. Fora da vista, mas na página. */}
      <div
        ref={source}
        className="share-source"
        aria-hidden="true"
        style={card.flame && card.flame !== 'auto'
          ? flameVars(FLAME_PALETTES[card.flame]) : undefined}
      >
        {card.art ? <Art name={card.art} size={96} /> : null}
      </div>
    </Sheet>
  );
}
