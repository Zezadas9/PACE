/**
 * Name, birth date and gender, editable after onboarding.
 *
 * Exists because a wrong birth date used to mean resetting the whole app: the
 * age feeds the metrics, so it has to be fixable in place.
 */

import { useState, type ReactElement } from 'react';
import { GENDER_OPTIONS, MAX_AGE, MIN_AGE } from '../../core/constants';
import type { DayKey, User } from '../../core/types';
import { ageFromBirthDate, todayKey } from '../../core/utils/date';
import { useApp } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Card, Chip, SectionHeader } from '../../ui/primitives';
import { DateField } from '../../ui/DateField';
import { Field, Input } from '../../ui/form';
import { t } from '../../i18n';

export function IdentitySection({ user }: { user: User }): ReactElement {
  const { repos } = useApp();
  const { toast } = useUi();
  const [error, setError] = useState<string | null>(null);

  const age = ageFromBirthDate(user.birthDate);

  const commitBirthDate = (value: DayKey | null): void => {
    if (value === null) {
      setError(t('Indica o dia, o mês e o ano.'));
      return;
    }
    if (value > todayKey()) {
      setError(t('A data de nascimento está no futuro.'));
      return;
    }
    const next = ageFromBirthDate(value);
    if (next == null || next < MIN_AGE || next > MAX_AGE) {
      setError(t('A idade tem de estar entre {0} e {1} anos.', MIN_AGE, MAX_AGE));
      return;
    }
    setError(null);
    repos.user.update({ birthDate: value });
    toast(t('Idade atualizada: {0} anos.', next));
  };

  return (
    <section>
      <SectionHeader title={t('Identidade')} />
      <Card>
        <div className="stack stack-5">
          <Field label={t('Nome')}>
            <Input
              key={`name-${user.id}`}
              defaultValue={user.name}
              maxLength={60}
              onBlur={(value) => {
                const name = value.trim();
                if (name && name !== user.name) repos.user.update({ name });
              }}
            />
          </Field>

          <Field
            label={t('Data de nascimento')}
            error={error ?? undefined}
            hint={!error && age != null ? t('{0} anos', age) : undefined}
          >
            <DateField
              idPrefix="profile-birth"
              value={user.birthDate}
              invalid={!!error}
              onChange={commitBirthDate}
            />
          </Field>

          <Field label={t('Género')}>
            <div className="chips">
              {GENDER_OPTIONS.map((option) => (
                <Chip
                  key={option.id}
                  label={option.label}
                  pressed={user.gender === option.id}
                  onClick={() => repos.user.update({ gender: option.id })}
                />
              ))}
            </div>
          </Field>
        </div>
      </Card>
    </section>
  );
}
