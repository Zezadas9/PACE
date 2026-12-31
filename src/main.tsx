import { showStartFailure } from './app/startFailure';
import { startLanguage } from './i18n';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/agenda.css';
import './styles/training.css';
import './styles/session.css';
import './styles/activity.css';
import './styles/nutrition.css';
import './styles/assistant.css';
import './styles/motion.css';
import './styles/brand.css';
import './styles/polish.css';
import './styles/rewards.css';
import './styles/art.css';
import './styles/hues.css';
import './styles/player.css';
import './styles/month.css';
import './styles/body.css';
import './styles/starter.css';
import './styles/tour.css';
import './styles/team.css';
import './styles/post.css';
import './styles/help.css';
import './styles/areas.css';

// A língua primeiro: há textos em constantes, que se leem ao carregar cada módulo.
void startLanguage()
  .then(() => import('./app/start'))
  .catch(() => {
    const root = document.getElementById('root');
    if (root) showStartFailure(root);
  });
