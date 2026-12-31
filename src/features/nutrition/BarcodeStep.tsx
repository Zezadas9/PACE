/**
 * Ler o código de barras de uma embalagem.
 *
 * Três maneiras de chegar ao mesmo número: a câmara, uma fotografia e escrevê-lo.
 * As duas últimas existem porque a câmara falha onde mais falta faz — sem
 * autorização, com pouca luz, num código amachucado.
 */

import {
  useCallback, useEffect, useRef, useState, type ReactElement,
} from 'react';
import { createFood } from '../../core/factories';
import type { Food } from '../../core/types';
import { isStoreCode, normalizeBarcode } from '../../domain/barcode';
import type { ScannerFailure, ScannerSession } from '../../platform/types';
import { findByBarcode, foodFromLabel } from '../../services/nutrition';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { t, tx } from '../../i18n';

type Phase =
  | { kind: 'camera' }
  | { kind: 'no_camera'; reason: ScannerFailure }
  | { kind: 'looking'; code: string }
  | { kind: 'missing'; code: string }
  | { kind: 'offline'; code: string };

const CAMERA_NOTES: Record<ScannerFailure, string> = {
  denied: t('A PACE não tem autorização para usar a câmara. Podes dá-la nas definições do browser, tirar uma fotografia ao código ou escrever o número.'),
  no_camera: t('Não encontrei uma câmara aqui. Escreve o número que está por baixo das barras.'),
  failed: t('A câmara não abriu. Tira uma fotografia ao código ou escreve o número.'),
};

export function BarcodeStep({
  onFound, onCreate, onBack, onClose,
}: {
  onFound: (food: Food) => void;
  /** O produto não existe na base de dados: cria-se com o código já posto. */
  onCreate: (food: Food) => void;
  onBack: () => void;
  onClose: () => void;
}): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const [phase, setPhase] = useState<Phase>({ kind: 'camera' });
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const look = useCallback((code: string) => {
    const mine = findByBarcode(repos, code);
    if (mine) {
      onFound(mine);
      return;
    }
    setProblem(null);
    setPhase({ kind: 'looking', code });
    void platform.foodDatabase.byBarcode(code).then((result) => {
      if (!mounted.current) return;
      if (result.kind === 'found') onFound(foodFromLabel(result.food, code));
      else setPhase({ kind: result.kind, code });
    });
  }, [repos, platform, onFound]);

  const scanned = useCallback((code: string) => {
    feedback.touch('medium');
    look(code);
  }, [feedback, look]);

  const typedCode = normalizeBarcode(typed);

  const fromPhoto = (file: File | undefined): void => {
    if (!file) return;
    setProblem(null);
    void platform.scanner.fromImage(file).then((code) => {
      if (!mounted.current) return;
      if (code) look(code);
      else setProblem(t('Não consegui ler o código nessa fotografia. Aproxima mais, com boa luz, ou escreve o número.'));
    });
  };

  const settled = phase.kind === 'missing' || phase.kind === 'offline';

  return (
    <Sheet
      title={t('Código de barras')}
      onClose={onClose}
      footer={settled ? (
        <>
          <Button variant="outline" label={t('Ler outro')} onClick={() => setPhase({ kind: 'camera' })} />
          <Button
            variant="primary"
            label={t('Criar alimento')}
            onClick={() => onCreate(createFood({ barcode: phase.code, source: 'manual' }))}
          />
        </>
      ) : <Button variant="outline" label={t('Voltar')} onClick={onBack} />}
    >
      <div className="stack stack-5">
        {phase.kind === 'camera' ? (
          <CameraView
            onCode={scanned}
            onFailure={(reason) => setPhase({ kind: 'no_camera', reason })}
          />
        ) : null}

        {phase.kind === 'no_camera' ? (
          <p className="t-body muted" role="status">{CAMERA_NOTES[phase.reason]}</p>
        ) : null}

        {phase.kind === 'looking' ? (
          <p className="t-body muted" role="status">{tx('A procurar o {0}…', phase.code)}</p>
        ) : null}

        {phase.kind === 'missing' ? (
          <div className="stack stack-2" role="status">
            <p className="t-h2">{t('Este produto não está na base de dados')}</p>
            <p className="t-body muted">
              {isStoreCode(phase.code)
                ? t('É um código da própria loja, de um produto pesado ou embalado lá. Cria-o com os valores do rótulo.')
                : t('Copia os valores do rótulo uma vez, e da próxima o código já o encontra.')}
            </p>
            <p className="t-sm muted-2">{phase.code}</p>
          </div>
        ) : null}

        {phase.kind === 'offline' ? (
          <div className="stack stack-3" role="status">
            <p className="t-h2">{t('Não consegui procurar')}</p>
            <p className="t-body muted">
              {t('Falta ligação à base de dados. Tenta outra vez, ou cria o alimento com os valores do rótulo.')}
            </p>
            <Button
              variant="ghost" icon="repeat" label={t('Tentar outra vez')}
              onClick={() => look(phase.code)}
            />
          </div>
        ) : null}

        {phase.kind === 'camera' || phase.kind === 'no_camera' ? (
          <>
            <Field
              label={t('Ou escreve o número')}
              htmlFor="barcode-number"
              error={typed.replace(/\D/g, '').length >= 13 && !typedCode
                ? t('Este número não bate certo. Confirma os algarismos.')
                : undefined}
            >
              <div className="food-search">
                <Input
                  id="barcode-number"
                  inputMode="numeric"
                  value={typed}
                  placeholder="5601234567890"
                  maxLength={20}
                  onChange={setTyped}
                />
                <Button
                  variant="primary"
                  label={t('Procurar')}
                  disabled={!typedCode}
                  onClick={() => { if (typedCode) look(typedCode); }}
                />
              </div>
            </Field>

            <label className="btn btn-ghost btn-block photo-pick">
              <span>{t('Usar uma fotografia do código')}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  fromPhoto(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
            {problem ? <p className="t-sm muted" role="alert">{problem}</p> : null}
          </>
        ) : null}
      </div>
    </Sheet>
  );
}

/** A câmara ligada enquanto isto estiver no ecrã, e desligada assim que sair. */
function CameraView({
  onCode, onFailure,
}: {
  onCode: (code: string) => void;
  onFailure: (reason: ScannerFailure) => void;
}): ReactElement {
  const { platform } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const [session, setSession] = useState<ScannerSession | null>(null);
  const [light, setLight] = useState(false);

  // Guardados, para a câmara não reiniciar sempre que o ecrã se redesenha.
  const handlers = useRef({ onCode, onFailure });
  handlers.current = { onCode, onFailure };

  useEffect(() => {
    const element = video.current;
    if (!element) return undefined;
    let gone = false;
    let active: ScannerSession | null = null;
    void platform.scanner
      .start(element, (code) => { if (!gone) handlers.current.onCode(code); })
      .then((result) => {
        if (typeof result === 'string') {
          if (!gone) handlers.current.onFailure(result);
          return;
        }
        // A folha pode ter fechado enquanto a pessoa dava a autorização.
        if (gone) { result.stop(); return; }
        active = result;
        setSession(result);
      });
    return () => {
      gone = true;
      active?.stop();
    };
  }, [platform]);

  return (
    <div className="stack stack-3">
      <div className="scanner" data-ready={String(session != null)}>
        <video ref={video} muted playsInline aria-label={t('Imagem da câmara')} />
        <span className="scanner-frame" aria-hidden="true" />
        {session?.torch ? (
          <button
            type="button"
            className="scanner-torch"
            aria-pressed={light}
            onClick={() => {
              const next = !light;
              void session.torch?.(next).then(() => setLight(next), () => undefined);
            }}
          >
            {t('Luz')}
          </button>
        ) : null}
      </div>
      <p className="t-sm muted-2 center" role="status">
        {session ? t('Aponta para as barras, a um palmo de distância.') : t('A abrir a câmara…')}
      </p>
    </div>
  );
}
