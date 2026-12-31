/**
 * O sono.
 *
 * A única secção da PACE onde tudo é escrito à mão — não há aqui medição
 * nenhuma, e o ecrã não finge que há. Enquanto não houver ligação ao Health,
 * isto é um diário: vale pela regularidade de o preencher, não pela precisão
 * dos números.
 *
 * Por isso o formulário é curto e nada é obrigatório. Quem só quer dizer que
 * dormiu mal toca numa palavra e sai.
 */

import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { useLocation } from 'react-router-dom';
import type { DayKey } from '../../core/types';
import { mediumDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { RECOMMENDED_MIN, durationOf } from '../../domain/sleep';
import {
  deleteNight, draftFor, hasAnything, overview, saveNight, type SleepDraft,
} from '../../services/sleep';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { EmptyState, Metric, Row, Rows } from '../../ui/data';
import { Field, Input } from '../../ui/form';
import { TimeField } from '../../ui/TimeField';
import { PageHeader } from '../../ui/page';
import { AskPace } from '../assistant/AskPace';
import { t, tx } from '../../i18n';

/** Cinco graus, com palavras: um número de 1 a 5 não diz o que significa. */
const QUALITY = [
  { value: 1, label: t('Péssima') },
  { value: 2, label: t('Má') },
  { value: 3, label: t('Assim-assim') },
  { value: 4, label: t('Boa') },
  { value: 5, label: t('Ótima') },
];

function toNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** "7h 30m", ou um traço. Nunca "0h" para uma noite que ninguém mediu. */
export function sleepText(minutes: number | null): string {
  return minutes == null ? '—' : format.duration(minutes * 60);
}

export function SleepScreen(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const version = useStoreVersion();

  const today = todayKey();
  const model = useMemo(() => overview(repos, today), [repos, today, version]);
  // Da agenda pode vir-se escrever a noite de outro dia.
  const asked = (useLocation().state as { dia?: DayKey } | null)?.dia;
  const [day] = useState<DayKey>(asked ?? today);
  const saved = useMemo(() => repos.sleepEntries.where(({ date }) => date === day).length > 0, [repos, day, version]);
  const [draft, setDraft] = useState<SleepDraft>(() => draftFor(repos, day));

  const patch = (changes: Partial<SleepDraft>): void => {
    setDraft((current) => ({ ...current, ...changes }));
  };

  const save = useCallback(() => {
    if (!saveNight(repos, draft)) { toast(t('Escreve pelo menos uma coisa sobre a noite.')); return; }
    feedback.play('complete');
    toast(t('Noite registada.'));
  }, [repos, draft, feedback, toast]);

  const remove = useCallback(() => {
    void (async () => {
      const ok = await confirm({
        title: t('Apagar esta noite?'), confirmLabel: t('Apagar'), danger: true,
      });
      if (!ok) return;
      deleteNight(repos, day);
      setDraft(draftFor(repos, day));
    })();
  }, [confirm, repos, day]);

  const duracao = draft.bedtime && draft.wakeTime
    ? durationOf({ ...draft, id: '', createdAt: '', updatedAt: '', source: 'manual' })
    : draft.durationMin;

  return (
    <Screen>
      <PageHeader
        eyebrow={t('Descanso')}
        art="sono"
        title={t('Sono')}
        subtitle={day === today ? t('Como dormiste esta noite.') : t('A noite que acabou em {0}.', mediumDate(day))}
      />

      <Card>
        <div className="grid-2">
          <Field label={t('Deitei-me')}>
            <TimeField
              ariaLabel={t('Hora a que te deitaste')}
              value={draft.bedtime ?? ''}
              onChange={(value) => patch({ bedtime: value || null })}
            />
          </Field>
          <Field label={t('Acordei')}>
            <TimeField
              ariaLabel={t('Hora a que acordaste')}
              value={draft.wakeTime ?? ''}
              onChange={(value) => patch({ wakeTime: value || null })}
            />
          </Field>
        </div>

        {draft.bedtime && draft.wakeTime ? (
          <p className="t-sm muted" style={{ marginTop: 'var(--s-3)' }}>
            {duracao == null
              ? t('Essas horas não fazem uma noite. Confere-as.')
              : t('Dormiste {0}.', sleepText(duracao))}
          </p>
        ) : (
          <Field label={t('Ou só as horas que dormiste')} hint={t('Se não souberes a que horas adormeceste.')}>
            <Input
              type="number"
              inputMode="decimal"
              unit="h"
              value={draft.durationMin == null ? '' : Math.round((draft.durationMin / 60) * 10) / 10}
              min={0}
              max={16}
              step={0.5}
              onChange={(value) => {
                const horas = toNumber(value);
                patch({ durationMin: horas == null ? null : Math.round(horas * 60) });
              }}
            />
          </Field>
        )}
      </Card>

      <Field label={t('Como foi a noite')}>
        <div className="chips">
          {QUALITY.map((option) => (
            <button
              key={option.value}
              type="button"
              className="chip"
              aria-pressed={draft.quality === option.value}
              onClick={() => patch({
                quality: draft.quality === option.value ? null : option.value,
              })}
            >
              <span className="dot" />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </Field>

      <div className="grid-2">
        <Field label={t('Acordei durante a noite')} hint={t('Quantas vezes.')}>
          <Input
            type="number"
            inputMode="numeric"
            value={draft.awakenings ?? ''}
            min={0}
            max={20}
            onChange={(value) => patch({ awakenings: toNumber(value) })}
          />
        </Field>
        <Field label={t('Notas')}>
          <Input
            value={draft.notes ?? ''}
            placeholder={t('Ex.: barulho na rua')}
            maxLength={120}
            onChange={(value) => patch({ notes: value || null })}
          />
        </Field>
      </div>

      <div className="live-actions">
        {saved ? (
          <Button variant="outline" block label={t('Apagar')} onClick={remove} />
        ) : null}
        <Button
          variant="primary"
          block
          label={saved ? t('Atualizar') : t('Registar')}
          onClick={save}
          disabled={!hasAnything(draft)}
        />
      </div>

      {model.week.nights > 0 ? (
        <section>
          <SectionHeader title={t('Últimos 7 dias')} />
          <Card variant="quiet">
            <div className="grid-2">
              <Metric label={t('Média por noite')} value={sleepText(model.week.averageMin)} />
              <Metric
                label={t('Noites registadas')}
                value={`${model.week.nights}`}
                suffix={t('de 7')}
              />
              <Metric
                label={t('Noites de 7h ou mais')}
                value={`${model.week.goodNights}`}
                suffix={model.week.measured > 0 ? t('de {0}', model.week.measured) : undefined}
              />
              <Metric
                label={t('Qualidade média')}
                value={model.week.averageQuality == null
                  ? '—'
                  : `${format.number(model.week.averageQuality, 1)}`}
                suffix={model.week.averageQuality == null ? undefined : t('de 5')}
              />
            </div>

            {model.week.bedtimeSpreadMin != null ? (
              <p className="t-sm muted-2" style={{ marginTop: 'var(--s-3)' }}>
                {model.week.bedtimeSpreadMin <= 60
                  ? t('Deitas-te sempre à mesma hora, com menos de uma hora de diferença.')
                  : t('A tua hora de deitar varia {0}. A regularidade conta tanto como o total.', format.duration(model.week.bedtimeSpreadMin * 60))}
              </p>
            ) : null}

            {model.week.measured < model.week.nights ? (
              <p className="t-sm muted-2" style={{ marginTop: 'var(--s-2)' }}>
                {tx('A média só conta as {0} noites com horas registadas.', model.week.measured)}
              </p>
            ) : null}
          </Card>
        </section>
      ) : null}

      <section>
        <SectionHeader title={t('Histórico')} />
        {model.recent.length === 0 ? (
          <EmptyState
            brand="sono"
            title={t('Ainda sem noites')}
            body={t('Regista a primeira acima. Ao fim de uma semana já dá para ver um padrão.')}
          />
        ) : (
          <Card variant="flush">
            <Rows>
              {model.recent.map((entry) => {
                const minutos = durationOf(entry);
                return (
                  <Row
                    key={entry.id}
                    brand="sono"
                    title={mediumDate(entry.date)}
                    sub={[
                      entry.bedtime && entry.wakeTime ? `${entry.bedtime} — ${entry.wakeTime}` : null,
                      entry.quality != null
                        ? QUALITY.find((q) => q.value === entry.quality)?.label ?? null
                        : null,
                      entry.awakenings ? t('acordaste {0}×', entry.awakenings) : null,
                    ].filter(Boolean).join(' · ') || t('Sem detalhes')}
                    trail={sleepText(minutos)}
                    data-good={minutos != null && minutos >= RECOMMENDED_MIN ? 'true' : undefined}
                  />
                );
              })}
            </Rows>
          </Card>
        )}
      </section>

      <Card variant="quiet">
        <p className="t-sm muted">
          {t('Isto é um diário, não uma medição: os números são os que escreves. Quando a PACE tiver ligação ao Health ou ao Health Connect, passa a ler as noites sozinha — e a categoria já está no ecrã de autorizações à espera disso.')}
        </p>
      </Card>

      <AskPace questions={[
        t('Como tenho dormido?'),
        t('Cria-me uma rotina de sono'),
        t('O meu sono está a afetar os treinos?'),
      ]} />
    </Screen>
  );
}
