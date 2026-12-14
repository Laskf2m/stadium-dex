import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

// Fontes: embutidas no app (funciona offline); na página do Claude vêm do Google Fonts.
if (import.meta.env.MODE === 'artifact') {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap';
  document.head.appendChild(l);
} else {
  import('@fontsource/press-start-2p/400.css');
  import('@fontsource/vt323/400.css');
}
import './lib/install';
import App from './App';
import { startCloud } from './lib/cloud';

// o app guarda e restaura a rolagem de cada tela; a restauração do navegador atrapalha ao voltar
try {
  history.scrollRestoration = 'manual';
} catch {
  /* ignorado */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startCloud().catch((e) => console.error('Conta indisponível', e));
