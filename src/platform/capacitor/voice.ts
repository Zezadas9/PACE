/** A voz que guia as sessões, a do próprio telemóvel. */

import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech';
import { language, locale } from '../../i18n';
import type { VoicePort } from '../types';

/** A voz do país da PACE, senão outra da mesma língua. */
async function findVoice(): Promise<string> {
  const { languages } = await TextToSpeech.getSupportedLanguages();
  const tags = languages.map((tag) => tag.replace('_', '-'));
  return tags.find((tag) => tag.toLowerCase() === locale().toLowerCase())
    ?? tags.find((tag) => tag.toLowerCase().startsWith(language()))
    ?? locale();
}

export class CapacitorVoicePort implements VoicePort {
  private lang: Promise<string> | null = null;

  supported(): boolean {
    return true;
  }

  /** O motor de voz demora a acordar: procura-se logo, para a primeira frase sair a horas. */
  unlock(): void {
    void this.voice();
  }

  speak(text: string, options: { interrupt?: boolean } = {}): void {
    if (text.trim() === '') return;
    void this.voice().then((lang) => TextToSpeech.speak({
      text,
      lang,
      rate: 1,
      category: 'playback',
      queueStrategy: options.interrupt ? QueueStrategy.Flush : QueueStrategy.Add,
    })).catch(() => {});
  }

  cancel(): void {
    void TextToSpeech.stop().catch(() => {});
  }

  private voice(): Promise<string> {
    this.lang ??= findVoice().catch(() => {
      this.lang = null;
      return locale();
    });
    return this.lang;
  }
}
