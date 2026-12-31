/**
 * PACE — o que o assistente pode ler.
 *
 * Ecrã próprio, e não uma linha nas definições, porque é a decisão mais
 * importante desta secção. Tudo começa desligado; cada categoria diz em
 * português o que abre; e desligar volta a fechar, sem asteriscos.
 */

import { useCallback, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PRIVACY_PATH } from '../../core/constants';
import type { AiDataCategory } from '../../core/types';
import { aiSettings, grantAll, grantedCount, setCategory, setEnabled } from '../../services/coach';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { Card, SectionHeader, Button } from '../../ui/primitives';
import { Switch } from '../../ui/Switch';
import { Rows } from '../../ui/data';
import { t } from '../../i18n';

interface CategoryEntry {
  id: AiDataCategory;
  title: string;
  subtitle: string;
}

const CATEGORIES: CategoryEntry[] = [
  { id: 'profile', title: t('Perfil'), subtitle: t('Idade, género, altura e peso.') },
  { id: 'goals', title: t('Objetivos'), subtitle: t('O que escolheste no perfil.') },
  {
    id: 'training',
    title: t('Treinos'),
    subtitle: t('Planos, exercícios, cargas, repetições e RPE.'),
  },
  { id: 'activity', title: t('Atividade'), subtitle: t('Corrida, caminhada e bicicleta.') },
  { id: 'nutrition', title: t('Alimentação'), subtitle: t('Refeições, alimentos e água.') },
  { id: 'habits', title: t('Hábitos'), subtitle: t('Hábitos e o que marcaste como feito.') },
  {
    id: 'feedback',
    title: t('Feedback'),
    subtitle: t('Dificuldade e notas que escreves no fim das sessões.'),
  },
  {
    id: 'sleep',
    title: t('Sono'),
    subtitle: t('As noites que registas: horas, qualidade e quantas vezes acordaste.'),
  },
];

export function ConsentScreen(): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const settings = aiSettings(repos);
  const counts = grantedCount(settings);
  void version;

  const toggleAll = useCallback((enabled: boolean) => {
    setEnabled(repos, enabled);
    feedback.touch();
    if (!enabled) toast(t('Assistente desligado. Deixa de ler os teus dados.'));
  }, [repos, feedback, toast]);

  /**
   * Ligar tudo continua a ser uma decisão, não um atalho silencioso: o diálogo
   * diz o que abre antes de abrir, e qualquer categoria se desliga depois.
   */
  const enableEverything = useCallback(() => {
    void (async () => {
      const ok = await confirm({
        title: t('Dar acesso a tudo?'),
        body: t('O assistente passa a ler perfil, objetivos, treinos, atividade, alimentação, hábitos, sono e feedback. Quando perguntas algo, isso vai para a Anthropic, a empresa que faz a IA. Podes desligar qualquer um a seguir.'),
        confirmLabel: t('Dar acesso'),
      });
      if (!ok) return;
      grantAll(repos);
      feedback.play('complete');
      toast(t('Acesso dado a todas as categorias.'));
    })();
  }, [confirm, repos, feedback, toast]);

  return (
    <Screen>
      <PageHeader
        eyebrow={t('Assistente')}
        title={t('O que posso ler')}
        subtitle={t('Nada está ligado por omissão. Escolhe tu.')}
      />

      <Card>
        <Switch
          brand="cadeado"
          checked={settings.enabled}
          title={t('Assistente ligado')}
          subtitle={settings.enabled
            ? t('Lê apenas as categorias que marcares abaixo.')
            : t('Desligado: não lê nada, nem responde com base nos teus dados.')}
          onChange={toggleAll}
        />
      </Card>

      <section>
        <SectionHeader
          title={t('Categorias')}
          actionLabel={counts.on < counts.total ? t('Ativar tudo') : undefined}
          onAction={counts.on < counts.total ? enableEverything : undefined}
        />
        <Card variant="flush">
          <Rows>
            {CATEGORIES.map((category) => (
              <Switch
                key={category.id}
                checked={settings.categories[category.id]}
                disabled={!settings.enabled}
                title={category.title}
                subtitle={category.subtitle}
                onChange={(value) => {
                  setCategory(repos, category.id, value);
                  feedback.touch();
                }}
              />
            ))}
          </Rows>
        </Card>
      </section>

      <Card variant="quiet">
        {/* O texto segue o motor que esta instalacao tem, e nao uma promessa
            escrita uma vez. Dizer "nada sai do dispositivo" numa build ligada
            ao Worker seria falso, e e exatamente aqui que nao pode ser. */}
        <p className="t-sm muted">
          {platform.assistant.isRemote()
            ? t('Quando perguntas algo, o que escreves ou juntas e as categorias que ligares acima vão para a Anthropic, a empresa que faz a IA. Passam pelo servidor da PACE, que não guarda nada.')
            : t('Esta cópia da aplicação não tem a IA ligada, por isso nada é enviado.')}
        </p>
        <p className="t-sm legal-links" style={{ marginTop: 'var(--s-2)' }}>
          <Link to={PRIVACY_PATH}>{t('Ler a política de privacidade')}</Link>
        </p>
      </Card>

      <Button variant="outline" block label={t('Voltar à conversa')} onClick={() => navigate('/ia')} />
    </Screen>
  );
}
