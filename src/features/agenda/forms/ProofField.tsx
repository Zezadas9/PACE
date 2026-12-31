/**
 * Como é que isto fica feito: com um toque, ou só com um registo a sério.
 *
 * Sem escolha, segue o título: ao escrever "Registar o que comi", a refeição fica
 * logo escolhida, e quem não a quiser troca.
 */

import type { ReactElement } from 'react';
import type { Habit, ProofKind } from '../../../core/types';
import { proofOf } from '../../../domain/proof';
import { Chip } from '../../../ui/primitives';
import { Field } from '../../../ui/form';
import { t } from '../../../i18n';

const OPTIONS: ReadonlyArray<{ id: ProofKind | 'tap'; label: string; hint: string }> = [
  { id: 'tap', label: t('Um toque'), hint: t('Fica feito quando tocas no círculo.') },
  { id: 'meal', label: t('Refeição'), hint: t('Só fica feito com uma refeição registada nesse dia.') },
  { id: 'water', label: t('Água'), hint: t('Cada copo de água que registas conta aqui, e cada toque aqui é um copo.') },
  { id: 'movement', label: t('Treino'), hint: t('Só fica feito com um treino ou uma atividade nesse dia.') },
  { id: 'sleep', label: t('Sono'), hint: t('Só fica feito com a noite registada.') },
  { id: 'weight', label: t('Peso'), hint: t('Só fica feito com o peso registado nesse dia.') },
];

export function ProofField({ item, onChange }: {
  item: { title: string; proof?: Habit['proof'] };
  onChange: (proof: ProofKind | 'tap') => void;
}): ReactElement {
  const current = proofOf(item) ?? 'tap';
  return (
    <Field label={t('Fica feito com')} hint={OPTIONS.find(({ id }) => id === current)!.hint}>
      <div className="chips">
        {OPTIONS.map(({ id, label }) => (
          <Chip key={id} label={label} pressed={id === current} onClick={() => onChange(id)} />
        ))}
      </div>
    </Field>
  );
}
