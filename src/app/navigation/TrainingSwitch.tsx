/**
 * Treinos e Atividade são o mesmo separador, com duas faces.
 *
 * Eram dois na barra de baixo, e sete separadores num telemóvel já não se
 * acertam com o polegar. Troca-se sem deixar rasto no histórico: "voltar" leva
 * ao ecrã de onde se veio, e não ao outro lado do botão.
 */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { Segmented } from '../../ui/form';

const SIDES = [
  { id: '/treino', label: 'Treinos' },
  { id: '/atividade', label: 'Atividade' },
] as const;

export function TrainingSwitch({ value }: { value: (typeof SIDES)[number]['id'] }): ReactElement {
  const navigate = useNavigate();
  return (
    <Segmented
      ariaLabel="Treinos ou atividade"
      value={value}
      options={SIDES}
      onChange={(path) => { if (path !== value) navigate(path, { replace: true }); }}
    />
  );
}
