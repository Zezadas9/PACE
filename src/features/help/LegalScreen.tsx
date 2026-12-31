/** A privacidade, os termos e como apagar tudo, dentro da aplicação. */

import { useEffect, useState, type ReactElement } from 'react';
import { HELP_PATH } from '../../core/constants';
import { language, locale, t } from '../../i18n';
import { LEGAL, pieces, updatedOn, withOwner, type Block, type LegalId, type LegalTexts } from '../../legal';
import { Button } from '../../ui/primitives';
import { HelpFrame } from './HelpFrame';

function Text({ children }: { children: string }): ReactElement {
  return (
    <>
      {pieces(children).map((piece, index) => {
        if (piece.bold) return <strong key={index}>{piece.text}</strong>;
        if (!piece.href) return <span key={index}>{piece.text}</span>;
        // O que é da aplicação abre nela; o resto, por fora.
        const outside = piece.href.startsWith('http');
        return (
          <a key={index} href={piece.href} {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}>
            {piece.text}
          </a>
        );
      })}
    </>
  );
}

const paragraph = (block: Block, key: number): ReactElement => (typeof block === 'string'
  ? <p key={key}><Text>{block}</Text></p>
  : <ul key={key}>{block.map((item) => <li key={item}><Text>{item}</Text></li>)}</ul>);

export function LegalScreen({ id }: { id: LegalId }): ReactElement {
  const [texts, setTexts] = useState<LegalTexts | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    LEGAL[language()]().then(
      (loaded) => { if (current) setTexts(loaded.default); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, []);

  if (!texts) {
    return (
      <HelpFrame title={failed ? t('Não consegui abrir esta página') : ''}>
        {failed ? (
          <>
            <p className="muted">{t('Vê se tens rede e tenta outra vez.')}</p>
            <Button variant="primary" block label={t('Tentar outra vez')} onClick={() => window.location.reload()} />
          </>
        ) : null}
      </HelpFrame>
    );
  }

  const doc = withOwner(texts, id, `#${HELP_PATH}`);
  return (
    <HelpFrame title={doc.title} subtitle={updatedOn(texts, locale())}>
      <article className="legal" key={id}>
        <p className="legal-intro"><Text>{doc.intro}</Text></p>
        {doc.sections.map((section) => (
          <section key={section.title}>
            <h2 className="t-h2">{section.title}</h2>
            {section.body.map(paragraph)}
          </section>
        ))}
      </article>
    </HelpFrame>
  );
}
