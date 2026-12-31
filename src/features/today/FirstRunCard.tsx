/**
 * O primeiro dia.
 *
 * Uma aplicação acabada de instalar não tem nada para mostrar, e mostrar cinco
 * caixas vazias a dizer isso é a pior maneira de o dizer: o ecrã fica cheio de
 * ausências e nenhuma delas indica por onde se começa.
 *
 * Este cartão substitui-as por um caminho. Desaparece sozinho no momento em
 * que existir a primeira coisa — não é um ecrã de boas-vindas que se despede,
 * é o que fica enquanto não há mais nada.
 */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { STARTER_PATH } from '../../core/constants';
import { useApp } from '../../app/providers/appContext';
import { Card } from '../../ui/primitives';
import { Row, Rows } from '../../ui/data';
import { BrandIcon } from '../../ui/BrandIcon';
import { t } from '../../i18n';

export function FirstRunCard({ name }: { name: string | null }): ReactElement {
  const navigate = useNavigate();
  const { platform } = useApp();

  return (
    <section>
      <Card>
        <div className="row">
          <BrandIcon name="sequencia" size={40} float />
          <div className="grow" style={{ marginLeft: 'var(--s-3)' }}>
            <p className="t-h2">
              {name ? t('Hoje começa, {0}.', name) : t('Hoje começa a tua jornada.')}
            </p>
            <p className="t-sm muted" style={{ marginTop: '0.3rem' }}>
              {t('A PACE está vazia porque ainda é tua. Escolhe uma coisa para hoje — o resto vem depois.')}
            </p>
          </div>
        </div>
      </Card>

      <Card variant="flush" className="first-run-steps">
        <Rows>
          {platform.assistant.isRemote() ? (
            <Row
              brand="ia"
              title={t('Pedir a primeira semana à IA')}
              sub={t('Cinco perguntas, e ela propõe os treinos e as refeições.')}
              chevron
              onClick={() => navigate(STARTER_PATH)}
            />
          ) : null}
          <Row
            brand="agenda"
            title={t('Criar o primeiro hábito')}
            sub={t('Beber água, alongar, ler. Algo que queiras repetir.')}
            chevron
            onClick={() => navigate('/agenda?criar=habito')}
          />
          <Row
            brand="treinos"
            title={t('Montar um treino')}
            sub={t('Ou pede um à PACE e ela monta-o por ti.')}
            chevron
            onClick={() => navigate('/treino')}
          />
          <Row
            brand="corrida"
            title={t('Registar uma atividade')}
            sub={t('Uma corrida, uma caminhada, um passeio de bicicleta.')}
            chevron
            onClick={() => navigate('/atividade')}
          />
        </Rows>
      </Card>
    </section>
  );
}
