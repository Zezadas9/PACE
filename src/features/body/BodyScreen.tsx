/**
 * A evolução do corpo: o peso num gráfico, e fotografias lado a lado.
 *
 * O ecrã mostra o que mudou e não diz se é bom. Há quem queira ganhar e quem
 * queira perder, e uma seta verde ou vermelha acertava só em metade.
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BODY_PATH } from '../../core/constants';
import type { DayKey } from '../../core/types';
import { mediumDate, shortDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { mass, round } from '../../core/utils/units';
import { within, type WeightPoint } from '../../domain/body';
import { recordWeight, removeWeight, weights } from '../../services/body';
import { useApp, useFeedback, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { EmptyState, Row, Rows } from '../../ui/data';
import { Field, Input, Segmented } from '../../ui/form';
import { PageHeader } from '../../ui/page';
import { Sheet } from '../../ui/Sheet';
import { PhotosSection } from './PhotosSection';
import { WeightChart, type ChartPoint } from './WeightChart';
import { t } from '../../i18n';

const RANGES = [
  { id: '30', label: t('1 mês'), days: 30 },
  { id: '90', label: t('3 meses'), days: 90 },
  { id: '365', label: t('1 ano'), days: 365 },
  { id: 'tudo', label: t('Tudo'), days: null },
] as const;
type RangeId = typeof RANGES[number]['id'];

/** Quantas medições a lista mostra antes de se pedir o resto. */
const LISTED = 6;

export function BodyScreen(): ReactElement {
  const { repos } = useApp();
  const version = useStoreVersion();
  const points = useMemo(() => weights(repos), [repos, version]);
  // Quem vem de um hábito que pede o peso já disse ao que vinha.
  const navigate = useNavigate();
  const asked = useLocation().state as { registar?: boolean; dia?: DayKey } | null;
  const wanted = asked?.registar === true;
  const [day] = useState(asked?.dia);
  const [editing, setEditing] = useState<WeightPoint | 'new' | null>(wanted ? 'new' : null);
  useEffect(() => {
    if (wanted) void navigate(BODY_PATH, { replace: true, state: null });
  }, [wanted, navigate]);

  return (
    <Screen>
      <PageHeader
        eyebrow={t('Perfil')} art="progresso" title={t('Evolução do corpo')}
        subtitle={t('O teu peso ao longo do tempo, e fotografias para comparar.')}
      />
      <WeightSection points={points} onEdit={setEditing} />
      <PhotosSection points={points} />
      {editing ? (
        <WeightSheet
          entry={editing === 'new' ? null : editing} latest={points.at(-1) ?? null}
          day={day} removable={points.length > 1} onClose={() => setEditing(null)}
        />
      ) : null}
    </Screen>
  );
}

function WeightSection({ points, onEdit }: {
  points: WeightPoint[];
  onEdit: (entry: WeightPoint | 'new') => void;
}): ReactElement {
  const { weightUnit } = usePreferences();
  const today = todayKey();
  const [range, setRange] = useState<RangeId>(() => (within(points, 90, today).length > 1 ? '90' : 'tudo'));
  const [selected, setSelected] = useState<DayKey | null>(null);
  const [all, setAll] = useState(false);

  if (points.length === 0) {
    return (
      <EmptyState
        brand="progresso" title={t('Ainda não há medições')} body={t('Regista o teu peso e o gráfico começa aqui.')}
        actionLabel={t('Registar o peso')} onAction={() => onEdit('new')}
      />
    );
  }

  const shown: ChartPoint[] = within(points, RANGES.find((entry) => entry.id === range)!.days, today)
    .map(({ date, weightKg }) => ({ date, value: mass.fromKg(weightKg, weightUnit)! }));
  const latest = points.at(-1)!;
  const picked = selected ? points.find((point) => point.date === selected) : undefined;
  const head = picked ?? latest;
  const newest = [...points].reverse();

  return (
    <section>
      <Card>
        <div className="weight-head">
          <div>
            <p className="weight-now">
              {format.weight(head.weightKg, weightUnit, false)}<small>{weightUnit}</small>
            </p>
            <p className="t-sm muted">{picked ? mediumDate(head.date) : t('Medido a {0}', shortDate(head.date))}</p>
          </div>
          <Button variant="accent" label={t('Registar')} onClick={() => onEdit('new')} />
        </div>
        {points.length > 1 ? (
          <>
            {shown.length > 0 ? (
              <WeightChart points={shown} unit={weightUnit} selected={selected} onSelect={setSelected} />
            ) : <p className="chart-empty t-sm muted-2">{t('Sem medições nestes dias.')}</p>}
            <div className="weight-ranges">
              <Segmented
                ariaLabel={t('Período do gráfico')} value={range}
                options={RANGES.map(({ id, label }) => ({ id, label }))}
                onChange={(id) => { setRange(id); setSelected(null); }}
              />
            </div>
            {shown.length > 1 ? <p className="t-sm muted weight-change">{change(shown, weightUnit)}</p> : null}
          </>
        ) : (
          <p className="t-sm muted" style={{ marginTop: 'var(--s-4)' }}>
            {t('Regista outra vez daqui a uns dias, e a linha começa a desenhar-se.')}
          </p>
        )}
      </Card>

      {points.length > 1 ? (
        <div style={{ marginTop: 'var(--s-6)' }}>
          <SectionHeader
            title={t('Medições')}
            {...(points.length > LISTED ? { actionLabel: all ? t('Ver menos') : t('Ver todas'), onAction: () => setAll(!all) } : {})}
          />
          <Card variant="flush">
            <Rows>
              {(all ? newest : newest.slice(0, LISTED)).map((point) => (
                <Row
                  key={point.date} title={shortDate(point.date)} trail={format.weight(point.weightKg, weightUnit)}
                  chevron onClick={() => onEdit(point)}
                />
              ))}
            </Rows>
          </Card>
        </div>
      ) : null}
    </section>
  );
}

/** O que mudou entre a primeira e a última medição do período. */
export function change(shown: ChartPoint[], unit: string): string {
  const first = shown[0]!;
  const difference = round(shown.at(-1)!.value - first.value, 1);
  if (difference === 0) return t('O mesmo que a {0}.', shortDate(first.date));
  return t('{0} {1} {2} do que a {3}.', difference > 0 ? t('Mais') : t('Menos'), format.number(Math.abs(difference)), unit, shortDate(first.date));
}

function WeightSheet({ entry, latest, day, removable, onClose }: {
  entry: WeightPoint | null;
  latest: WeightPoint | null;
  /** O dia de quem veio de um hábito da agenda. */
  day?: DayKey;
  removable: boolean;
  onClose: () => void;
}): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const { weightUnit } = usePreferences();
  const [date, setDate] = useState<DayKey>(entry?.date ?? day ?? todayKey());
  const [typed, setTyped] = useState(entry ? String(mass.fromKg(entry.weightKg, weightUnit)) : '');
  const [error, setError] = useState<string | undefined>();

  const save = (): void => {
    const value = Number(typed.replace(',', '.'));
    if (!typed.trim() || !recordWeight(repos, date, mass.toKg(value, weightUnit))) {
      setError(date > todayKey() ? t('Esse dia ainda não chegou.') : t('Esse peso não parece certo. Confere-o.'));
      return;
    }
    // Mudar o dia de uma medição é movê-la, e não ficar com duas.
    if (entry && entry.date !== date) removeWeight(repos, entry.date);
    feedback.play('complete');
    toast(t('Peso registado.'));
    onClose();
  };
  const remove = async (): Promise<void> => {
    if (!await confirm({ title: t('Apagar esta medição?'), confirmLabel: t('Apagar'), danger: true })) return;
    removeWeight(repos, entry!.date);
    onClose();
  };

  return (
    <Sheet
      title={entry ? t('Corrigir a medição') : t('Registar o peso')} onClose={onClose}
      footer={(
        <div className="stack stack-2">
          <Button variant="primary" block label={t('Guardar')} onClick={save} />
          {entry && removable ? <Button variant="ghost" block label={t('Apagar medição')} onClick={() => void remove()} /> : null}
        </div>
      )}
    >
      <div className="stack stack-4">
        <Field label={t('Peso')} error={error} hint={t('De manhã, antes de comer, os números comparam-se melhor.')}>
          <Input
            inputMode="decimal" unit={weightUnit} value={typed} invalid={Boolean(error)}
            placeholder={latest ? format.weight(latest.weightKg, weightUnit, false) : ''}
            onChange={(value) => { setTyped(value); setError(undefined); }}
          />
        </Field>
        <Field label={t('Dia')}>
          <Input type="date" value={date} max={todayKey()} onChange={(value) => { if (value) setDate(value); }} />
        </Field>
      </div>
    </Sheet>
  );
}
