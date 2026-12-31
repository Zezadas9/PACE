/**
 * Qual das janelas abertas está por cima.
 *
 * Todas ouvem o Escape e o botão de voltar do Android, e só a de cima se pode
 * fechar: uma confirmação sobre uma folha não pode levar a folha atrás.
 */

/** A de cima, ou null. Uma confirmação fica sempre por cima das folhas. */
export function topOverlay(): Element | null {
  const open = [...document.querySelectorAll('[aria-modal="true"]')];
  return open.filter((panel) => panel.getAttribute('role') === 'alertdialog').at(-1) ?? open.at(-1) ?? null;
}

/** Fecha a de cima, como o Escape. False quando não há nenhuma. */
export function closeTopOverlay(): boolean {
  if (!topOverlay()) return false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  return true;
}
