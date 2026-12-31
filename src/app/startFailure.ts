/**
 * Quando nem o código da aplicação chegou: sem rede da primeira vez, ou com uma
 * versão nova publicada a meio. Não há React, e por isso escreve-se à mão.
 */

import { t } from '../i18n';

export function showStartFailure(root: HTMLElement): void {
  const box = document.createElement('div');
  box.className = 'boot';
  box.setAttribute('role', 'alert');

  const title = document.createElement('h1');
  title.className = 't-h1';
  title.textContent = t('A PACE não arrancou');

  const body = document.createElement('p');
  body.className = 't-sm muted';
  body.textContent = t('Vê se tens rede e tenta outra vez. O que já registaste continua guardado.');

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = t('Tentar outra vez');
  retry.addEventListener('click', () => window.location.reload());

  box.append(title, body, retry);
  root.replaceChildren(box);
}
