/**
 * Sound, vibration and voice.
 *
 * Both default on because they are what makes a tap feel like it landed, but
 * both are one switch away — an app that insists on making noise is an app
 * people mute at the OS level and then never hear from again.
 */

import { useEffect, useState, type ReactElement } from 'react';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Rows } from '../../ui/data';
import { Switch } from '../../ui/Switch';
import { t } from '../../i18n';

export function FeedbackSection(): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const canSpeak = platform.voice.supported();
  useStoreVersion();

  const settings = repos.settings.get().feedback;

  /**
   * iOS has no Vibration API at all — Safari has never shipped it, installed to
   * the home screen or not. Saying so beats a switch that does nothing.
   */
  const [canVibrate, setCanVibrate] = useState(true);
  useEffect(() => { setCanVibrate('vibrate' in navigator); }, []);

  return (
    <section>
      <SectionHeader title={t('Som, vibração e voz')} />
      <Card variant="flush">
        <Rows>
          <Switch
            brand="som"
            checked={settings.sound}
            title={t('Som')}
            subtitle={t('Confirmações curtas ao concluir algo. Toca uma vez para ouvires.')}
            onChange={(sound) => {
              repos.settings.updateFeedback({ sound });
              feedback.setPreferences(sound, settings.haptics);
              // Play the cue as it is switched on, so the choice is audible.
              if (sound) feedback.play('complete');
            }}
          />
          <Switch
            brand="vibracao"
            checked={settings.haptics && canVibrate}
            disabled={!canVibrate}
            title={t('Vibração')}
            subtitle={
              canVibrate
                ? t('Resposta tátil nos toques.')
                : t('O iPhone não permite vibração a aplicações web. Fica ativa na versão nativa.')
            }
            onChange={(haptics) => {
              repos.settings.updateFeedback({ haptics });
              feedback.setPreferences(settings.sound, haptics);
            }}
          />
          <Switch
            brand="som"
            checked={settings.voice && canSpeak}
            disabled={!canSpeak}
            title={t('Voz nas sessões')}
            subtitle={
              canSpeak
                ? t('Diz o que fazer durante as corridas do plano e os treinos.')
                : t('Este aparelho não tem síntese de voz.')
            }
            onChange={(voice) => {
              repos.settings.updateFeedback({ voice });
              if (voice) {
                platform.voice.unlock();
                platform.voice.speak(t('A voz está ligada.'), { interrupt: true });
              } else {
                platform.voice.cancel();
              }
            }}
          />
        </Rows>
      </Card>
    </section>
  );
}
