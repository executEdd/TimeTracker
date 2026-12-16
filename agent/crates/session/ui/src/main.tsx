import { domMax, LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './aura/aura-cristal.js';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root en index.html');

createRoot(root).render(
  <StrictMode>
    {/* Motion con animaciones de diseño (`layout`: Aura baja y sube con suavidad cuando cambia
        el contenido del panel), respetando "reducir movimiento" de Windows. Lo que no dice cómo
        moverse (presionar un botón) va con un resorte sin rebote. */}
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user" transition={{ type: 'spring', bounce: 0, duration: 0.25 }}>
        <App />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
