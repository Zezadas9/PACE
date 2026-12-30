/**
 * Fotografias do corpo, lado a lado.
 *
 * Ficam só neste telemóvel, e o ecrã di-lo: quem as tira precisa de saber que
 * ninguém as vê, e também que não há cópia delas em mais lado nenhum.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { DayKey } from '../../core/types';
import { shortDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { createId } from '../../core/utils/id';
import type { BodyPhoto } from '../../platform/types';
import type { WeightPoint } from '../../domain/body';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { Sheet } from '../../ui/Sheet';
import { reducePhoto } from './photo';

interface ShownPhoto extends BodyPhoto {
  url: string;
}

/** As fotografias guardadas, ou 'closed' quando este browser não as deixa guardar. */
function usePhotos(): { photos: ShownPhoto[] | 'closed' | null; reload: () => Promise<void> } {
  const { platform } = useApp();
  const [photos, setPhotos] = useState<ShownPhoto[] | 'closed' | null>(null);
  const urls = useRef<string[]>([]);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    let next: ShownPhoto[] | 'closed';
    try {
      next = (await platform.photos.list()).map((photo) => ({ ...photo, url: URL.createObjectURL(photo.image) }));
    } catch {
      next = 'closed';
    }
    const old = urls.current;
    urls.current = next === 'closed' ? [] : next.map((photo) => photo.url);
    if (alive.current) setPhotos(next);
    else urls.current.forEach((url) => URL.revokeObjectURL(url));
    old.forEach((url) => URL.revokeObjectURL(url));
  }, [platform]);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current = [];
    };
  }, [reload]);

  return { photos, reload };
}

export function PhotosSection({ points }: { points: WeightPoint[] }): ReactElement {
  const { platform } = useApp();
  const { weightUnit } = usePreferences();
  const { confirm, toast } = useUi();
  const { photos, reload } = usePhotos();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ image: Blob; url: string; date: DayKey } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [sides, setSides] = useState<{ left: string | null; right: string | null }>({ left: null, right: null });

  if (photos === null) return <section><SectionHeader title="Fotografias" /></section>;
  if (photos === 'closed') {
    return (
      <section>
        <SectionHeader title="Fotografias" />
        <Card variant="quiet">
          <p className="muted">Este browser não deixa a PACE guardar fotografias. Se estás numa janela privada, abre numa normal.</p>
        </Card>
      </section>
    );
  }

  const left = photos.find((photo) => photo.id === sides.left) ?? photos[0];
  const right = photos.find((photo) => photo.id === sides.right) ?? photos.at(-1);
  const open = photos.find((photo) => photo.id === viewing);
  const weightOn = (date: DayKey): string | null => {
    const point = points.find((entry) => entry.date === date);
    return point ? format.weight(point.weightKg, weightUnit) : null;
  };

  const choose = async (input: HTMLInputElement): Promise<void> => {
    const file = input.files?.[0];
    // Para a mesma fotografia se poder escolher outra vez.
    input.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const image = await reducePhoto(file);
      setDraft({ image, url: URL.createObjectURL(image), date: todayKey() });
    } catch {
      toast('Não consegui abrir essa fotografia. Tenta outra.');
    } finally {
      setBusy(false);
    }
  };
  const drop = (): void => {
    if (draft) URL.revokeObjectURL(draft.url);
    setDraft(null);
  };
  const save = async (): Promise<void> => {
    if (!draft) return;
    try {
      await platform.photos.add({ id: createId(), date: draft.date, image: draft.image });
      drop();
      await reload();
      toast('Fotografia guardada neste telemóvel.');
    } catch {
      toast('Não consegui guardar a fotografia. Pode faltar espaço no telemóvel.');
    }
  };
  const remove = async (photo: ShownPhoto): Promise<void> => {
    const ok = await confirm({
      title: 'Apagar esta fotografia?', body: 'Não há cópia dela em mais lado nenhum.', confirmLabel: 'Apagar', danger: true,
    });
    if (!ok) return;
    setViewing(null);
    await platform.photos.remove(photo.id).catch(() => toast('Não consegui apagar a fotografia.'));
    await reload();
  };

  return (
    <section>
      <SectionHeader title="Fotografias" />
      <div className="stack stack-4">
        {left && right && left !== right ? (
          <div className="photo-pair">
            {[left, right].map((photo) => (
              <button key={photo.id} type="button" onClick={() => setViewing(photo.id)}>
                <img src={photo.url} alt={`Fotografia de ${shortDate(photo.date)}`} />
                <span className="title">{shortDate(photo.date)}</span>
                {weightOn(photo.date) ? <span className="sub">{weightOn(photo.date)}</span> : null}
              </button>
            ))}
          </div>
        ) : (
          <Card variant="quiet">
            <p className="muted">
              {photos.length === 0
                ? 'Tira uma fotografia hoje e outra daqui a umas semanas: a PACE põe-nas lado a lado.'
                : 'Já tens a primeira. Com a segunda, ficam as duas lado a lado.'}
              {' '}Com a mesma luz, a mesma distância e a mesma pose compara-se melhor.
            </p>
          </Card>
        )}

        {photos.length > 2 || (photos.length > 0 && left === right) ? (
          <div className="photo-strip">
            {photos.map((photo) => (
              <button key={photo.id} type="button" onClick={() => setViewing(photo.id)}>
                <img src={photo.url} alt={`Fotografia de ${shortDate(photo.date)}`} loading="lazy" decoding="async" />
                <span className="sub">{shortDate(photo.date)}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="grid-2">
          <Button variant="outline" block icon="camera" label={busy ? 'A preparar…' : 'Tirar'} disabled={busy} onClick={() => camera.current?.click()} />
          <Button variant="outline" block icon="image" label="Escolher" disabled={busy} onClick={() => gallery.current?.click()} />
        </div>
        <p className="t-sm muted-2">
          Ficam só neste telemóvel: não vão para a conta, nem para a cópia de segurança, nem para a IA.
          Se apagares a aplicação, limpares os dados do browser ou mudares de telemóvel, perdem-se.
        </p>
      </div>

      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Tirar uma fotografia" onChange={(event) => void choose(event.currentTarget)} />
      <input ref={gallery} type="file" accept="image/*" hidden aria-label="Escolher uma fotografia" onChange={(event) => void choose(event.currentTarget)} />

      {draft ? (
        <Sheet title="Guardar a fotografia" onClose={drop} footer={<Button variant="primary" block label="Guardar" onClick={() => void save()} />}>
          <div className="stack stack-4">
            <img className="photo-large" src={draft.url} alt="A fotografia escolhida" />
            <Field label="Dia em que foi tirada">
              <Input
                type="date" value={draft.date} max={todayKey()}
                onChange={(value) => { if (value && value <= todayKey()) setDraft({ ...draft, date: value }); }}
              />
            </Field>
          </div>
        </Sheet>
      ) : null}

      {open ? (
        <Sheet title={shortDate(open.date)} subtitle={weightOn(open.date) ?? undefined} onClose={() => setViewing(null)}>
          <div className="stack stack-3">
            <img className="photo-large" src={open.url} alt={`Fotografia de ${shortDate(open.date)}`} />
            {photos.length > 2 ? (
              <div className="grid-2">
                <Button variant="outline" block label="Pôr à esquerda" onClick={() => { setSides({ left: open.id, right: right!.id === open.id ? left!.id : right!.id }); setViewing(null); }} />
                <Button variant="outline" block label="Pôr à direita" onClick={() => { setSides({ left: left!.id === open.id ? right!.id : left!.id, right: open.id }); setViewing(null); }} />
              </div>
            ) : null}
            <Button variant="outline" block icon="upload" label="Guardar fora da PACE" onClick={() => void platform.share.image(open.image, `pace-${open.date}.jpg`)} />
            <Button variant="danger" block label="Apagar" onClick={() => void remove(open)} />
          </div>
        </Sheet>
      ) : null}
    </section>
  );
}
