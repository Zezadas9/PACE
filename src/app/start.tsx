/** Abre a aplicação, já com a língua escolhida. Ver `src/main.tsx`. */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { rememberPushTexts } from '../services/pushTexts';
import { App } from './App';
import { registerServiceWorker } from './registerServiceWorker';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');

registerServiceWorker();
void rememberPushTexts();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
