/** As línguas da PACE. As mesmas de `src/i18n/index.ts`. */

export const LANGUAGES = ['pt', 'en', 'es', 'fr'] as const;
export type Language = typeof LANGUAGES[number];

/** Uma aplicação antiga não diz a língua, e só falava português. */
export const languageOf = (value: unknown): Language =>
  LANGUAGES.find((language) => language === value) ?? 'pt';

/** O que o servidor diz por sua conta na conversa, quando a resposta veio incompleta. */
export const NOTICES: Record<Language, { lostAction: string; onlyAction: string }> = {
  pt: {
    lostAction: 'A proposta não ficou completa e por isso não aparece o botão. Pede outra vez, por favor.',
    onlyAction: 'Preparei isto para confirmares.',
  },
  en: {
    lostAction: 'The proposal came back incomplete, so there’s no button for it. Please ask again.',
    onlyAction: 'Here’s something for you to confirm.',
  },
  es: {
    lostAction: 'La propuesta no llegó completa y por eso no aparece el botón. Pídela otra vez, por favor.',
    onlyAction: 'He preparado esto para que lo confirmes.',
  },
  fr: {
    lostAction: 'La proposition est arrivée incomplète, donc le bouton n’apparaît pas. Redemande-la, s’il te plaît.',
    onlyAction: 'Voici ce que j’ai préparé, à toi de confirmer.',
  },
};
