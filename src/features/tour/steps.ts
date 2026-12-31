/**
 * A volta pela aplicação: uma paragem em cada separador, com o ecrã verdadeiro
 * por trás. Uma ou duas frases por paragem, porque ninguém lê um manual.
 */

import type { BrandIconName } from '../../ui/BrandIcon';
import { t } from '../../i18n';

export interface TourStep {
  /** O separador onde se para. */
  path: string;
  brand: BrandIconName;
  title: string;
  body: string;
}

export function tourSteps(name: string | null): TourStep[] {
  return [
    {
      path: '/hoje',
      brand: 'progresso',
      title: name ? t('Olá, {0}!', name) : t('Olá!'),
      body: t('Aqui no Hoje vês o que tens para fazer e a tua chama. Basta um registo por dia, seja ele qual for, para ela crescer.'),
    },
    {
      path: '/agenda',
      brand: 'agenda',
      title: t('A tua agenda'),
      body: t('Hábitos, compromissos e o teu horário. Toca no + para juntar o primeiro.'),
    },
    {
      path: '/treino',
      brand: 'treinos',
      title: t('Treinos e corridas'),
      body: t('Monta treinos e segue-os série a série. As corridas, as caminhadas e a bicicleta também vivem aqui.'),
    },
    {
      path: '/alimentacao',
      brand: 'alimentacao',
      title: t('O que comes'),
      body: t('Procura um alimento ou lê o código de barras da embalagem. As contas fazem-se sozinhas.'),
    },
    {
      path: '/ia',
      brand: 'ia',
      title: t('A IA que te ajuda'),
      body: t('Pede-lhe um treino ou uma receita, ou manda-lhe fotos, ficheiros e links. Só lê o que autorizares, e nada muda sem confirmares.'),
    },
    {
      path: '/perfil',
      brand: 'perfil',
      title: t('O teu perfil'),
      body: t('Muda o tema, liga os lembretes e cria a conta que guarda os teus dados. No fundo da página podes rever este tutorial.'),
    },
  ];
}
