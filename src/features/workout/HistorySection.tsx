/**
 * Past sessions and the progression of individual lifts.
 *
 * Two views of the same records: what you did (history) and how a movement has
 * moved (progress). The second is the one that answers "am I getting stronger",
 * so it is keyed on the exercise rather than the plan.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { POST_PATH } from '../../core/constants';
import type { Exercise } from '../../core/types';
import { mediumDate } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import * as training from '../../domain/training';
import { useApp, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { EmptyState, Row, Rows } from '../../ui/data';
import { Segmented } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { workoutGlyph } from '../../ui/sportGlyph';
import { t, tx } from '../../i18n';

export function HistorySection(): ReactElement {
  const { repos } = useApp();
  const navigate = useNavigate();
  const preferences = usePreferences();
  const version = useStoreVersion();
  const [tab, setTab] = useState<'history' | 'progress'>('history');
  const [exerciseId, setExerciseId] = useState<string | null>(null);

  const { sessions, exercises } = useMemo(() => {
    const allSessions = repos.workoutSessions.all();
    const allWorkouts = repos.workouts.all();
    return {
      sessions: training.history(allSessions, allWorkouts, 20),
      exercises: training.trainedExercises(allSessions, allWorkouts, repos.exercises.all()),
    };
  }, [repos, version]);

  if (sessions.length === 0) {
    return (
      <section>
        <SectionHeader title={t('Histórico')} />
        <EmptyState
          brand="estatisticas"
          title={t('Ainda sem sessões')}
          body={t('Depois do primeiro treino, o histórico e a evolução das cargas aparecem aqui.')}
        />
      </section>
    );
  }

  const selected = exerciseId ?? exercises[0]?.exercise.id ?? null;

  return (
    <section>
      <SectionHeader title={t('Histórico')} />
      <div className="stack stack-4">
        <Segmented
          ariaLabel={t('Vista do histórico')}
          value={tab}
          options={[
            { id: 'history', label: t('Sessões') },
            { id: 'progress', label: t('Evolução') },
          ]}
          onChange={setTab}
        />

        {tab === 'history' ? (
          <Card variant="flush">
            <Rows>
              {sessions.map((row) => (
                <div className="workout-row" key={row.session.id}>
                <Row
                  {...workoutGlyph({
                    title: row.title,
                    type: row.workout?.type ?? 'other',
                  })}
                  title={row.title}
                  sub={[
                    mediumDate(row.session.date),
                    format.duration(row.durationSec),
                    row.volumeKg > 0 && training.volumeApplies(row.workout)
                      ? `${format.number(row.volumeKg, 0)} kg`
                      : row.reps > 0 ? t('{0} reps', row.reps) : null,
                  ].filter(Boolean).join(' · ')}
                  trail={row.session.perceivedEffort ? t('RPE {0}', row.session.perceivedEffort) : null}
                />
                <button
                  type="button" className="workout-play" aria-label={t('Publicar {0}', row.title)}
                  onClick={() => void navigate(`${POST_PATH}/treino/${row.session.id}`)}
                >
                  <Icon name="upload" />
                </button>
                </div>
              ))}
            </Rows>
          </Card>
        ) : (
          <ExerciseProgress
            exercises={exercises.map((row) => row.exercise)}
            selectedId={selected}
            onSelect={setExerciseId}
            preferences={preferences}
          />
        )}
      </div>
    </section>
  );
}

function ExerciseProgress({
  exercises, selectedId, onSelect, preferences,
}: {
  exercises: Exercise[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  preferences: import('../../core/types').UserPreferences;
}): ReactElement {
  const { repos } = useApp();
  const version = useStoreVersion();

  const points = useMemo(
    () => (selectedId
      ? training.exerciseProgress(
          selectedId, repos.workoutSessions.all(), repos.workouts.all())
      : []),
    [repos, selectedId, version],
  );

  if (exercises.length === 0) {
    return (
      <EmptyState
        brand="progresso"
        title={t('Sem exercícios concluídos')}
        body={t('A evolução aparece assim que terminares as séries de um exercício.')}
      />
    );
  }

  const loads = points.map((point) => point.topLoadKg ?? 0);
  const peak = Math.max(1, ...loads);
  const first = points[0];
  const last = points[points.length - 1];
  const delta =
    first?.topLoadKg != null && last?.topLoadKg != null ? last.topLoadKg - first.topLoadKg : null;

  return (
    <div className="stack stack-4">
      <div className="chips-scroll">
        {exercises.map((exercise) => (
          <button
            key={exercise.id}
            type="button"
            className="chip"
            aria-pressed={exercise.id === selectedId}
            onClick={() => onSelect(exercise.id)}
          >
            <span className="dot" />
            <span>{exercise.name}</span>
          </button>
        ))}
      </div>

      {points.length === 0 ? (
        <EmptyState icon="chart" title={t('Sem registos para este exercício')} />
      ) : (
        <Card>
          <div className="row row-between">
            <div>
              <p className="t-eyebrow">{t('Carga máxima')}</p>
              <p className="t-title" style={{ marginTop: '0.25rem' }}>
                {last?.topLoadKg != null
                  ? format.weight(last.topLoadKg, preferences.weightUnit)
                  : t('{0} reps', last?.totalReps ?? 0)}
              </p>
            </div>
            {delta != null && delta !== 0 ? (
              <span className={delta > 0 ? 'delta up' : 'delta down'}>
                {delta > 0 ? '+' : ''}
                {format.number(delta, 1)} kg
              </span>
            ) : null}
          </div>

          {/* A sparkline, not a chart: the shape is the point, not the axis. */}
          <div className="spark" aria-hidden="true">
            {points.map((point) => (
              <span key={point.date} className="spark-bar">
                <i style={{ height: `${Math.round(((point.topLoadKg ?? 0) / peak) * 100)}%` }} />
              </span>
            ))}
          </div>

          <div className="rows" style={{ marginTop: 'var(--s-4)' }}>
            {points.slice(-5).reverse().map((point) => (
              <div key={point.date} className="row-item" style={{ paddingInline: 0 }}>
                <span className="grow">
                  <span className="title">{mediumDate(point.date)}</span>
                  <span className="sub">
                    {tx('{0} séries · {1} reps{2}', point.sets, point.totalReps, point.volumeKg > 0 ? ` · ${format.number(point.volumeKg, 0)} kg` : '')}
                  </span>
                </span>
                <span className="trail t-num">
                  {point.topLoadKg != null ? format.weight(point.topLoadKg, preferences.weightUnit) : '—'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
