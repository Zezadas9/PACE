import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerServiceWorker } from './app/registerServiceWorker';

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
import './styles/areas.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');

registerServiceWorker();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
