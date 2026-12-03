import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { mockLogin } from './api/mock';
import { setSession } from './auth/session';
import { routes } from './routes';
import './index.css';
// Registra <aura-cristal> (solo en el navegador: las pruebas renderizan en Node).
import '@aura/aura-cristal.js';

// En la simulación, con VITE_MOCK_USER se entra directo como ese usuario; sin él, se pasa por /login.
const mockUser = import.meta.env.VITE_MOCK === '1' ? import.meta.env.VITE_MOCK_USER : undefined;
if (mockUser) {
  const session = mockLogin(mockUser);
  if (session) setSession(session);
}

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root en index.html');

const router = createBrowserRouter(routes);

createRoot(root).render(
  <StrictMode>
    {/* Motion ligero y respetando "reducir movimiento" del sistema. */}
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
