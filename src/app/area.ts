/**
 * Em que área da aplicação se está.
 *
 * Cada área tem a sua cor (ver `styles/areas.css`): sabe-se onde se está sem ler
 * o título, e o ecrã inteiro — botões, barras, anéis — responde com ela.
 */

export type Area =
  | 'hoje' | 'agenda' | 'treino' | 'atividade' | 'alimentacao' | 'sono' | 'conquistas' | 'ia' | 'perfil'
  | 'equipa';

const PATHS: ReadonlyArray<[string, Area]> = [
  ['/agenda', 'agenda'],
  ['/treino', 'treino'],
  ['/atividade', 'atividade'],
  ['/alimentacao', 'alimentacao'],
  ['/sono', 'sono'],
  ['/conquistas', 'conquistas'],
  ['/mes', 'conquistas'],
  ['/ia', 'ia'],
  ['/assinatura', 'ia'],
  ['/plano-inicial', 'ia'],
  ['/perfil', 'perfil'],
  ['/corpo', 'perfil'],
  ['/ajuda', 'perfil'],
  ['/privacidade', 'perfil'],
  ['/termos', 'perfil'],
  ['/apagar-conta', 'perfil'],
  ['/equipa', 'equipa'],
];

export function areaOf(pathname: string): Area {
  return PATHS.find(([base]) => pathname === base || pathname.startsWith(`${base}/`))?.[1] ?? 'hoje';
}
