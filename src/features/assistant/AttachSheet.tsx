/**
 * O que se pode juntar a uma mensagem: fotografias, ficheiros ou um link.
 *
 * Três caminhos à vista, em vez de um botão de câmara que também abria
 * documentos sem o dizer.
 */

import { useState, type ReactElement } from 'react';
import { asLink } from '../../core/utils/links';
import { Row, Rows } from '../../ui/data';
import { Field } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { t } from '../../i18n';

export function AttachSheet({ onMedia, onFiles, onLink, onClose }: {
  onMedia: () => void;
  onFiles: () => void;
  onLink: (url: string) => void;
  onClose: () => void;
}): ReactElement {
  const [link, setLink] = useState('');
  const [invalid, setInvalid] = useState(false);

  return (
    <Sheet title={t('Juntar à mensagem')} onClose={onClose}>
      <Rows>
        <Row icon="image" title={t('Fotos e vídeos')} sub={t('Da galeria, ou tiradas agora')} chevron onClick={onMedia} />
        <Row icon="file" title={t('Ficheiros')} sub={t('PDF, Word, Excel, PowerPoint ou texto')} chevron onClick={onFiles} />
      </Rows>
      <form
        className="attach-link"
        // As mensagens do browser vêm na língua dele, e aqui há uma melhor.
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const url = asLink(link);
          if (url) onLink(url);
          else setInvalid(true);
        }}
      >
        <Field
          label={t('Link')}
          htmlFor="attach-link"
          hint={t('A PACE abre a página e a IA lê o que lá está.')}
          error={invalid ? t('Isso não parece um link. Copia-o inteiro, por exemplo receitas.pt/sopa.') : undefined}
        >
          <div className="attach-link-row">
            <input
              id="attach-link"
              className="input"
              type="url"
              inputMode="url"
              value={link}
              placeholder={t('Cola aqui o link')}
              autoComplete="off"
              autoCapitalize="none"
              aria-invalid={invalid || undefined}
              onChange={(event) => { setLink(event.target.value); setInvalid(false); }}
            />
            <Button type="submit" label={t('Juntar')} disabled={link.trim() === ''} />
          </div>
        </Field>
      </form>
    </Sheet>
  );
}
