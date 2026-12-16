import { domMax, LazyMotion, MotionConfig } from 'motion/react';
import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createHashRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { mockLogin } from './api/mock';
import { setSession } from './auth/session';
import { Loading } from './components/ui/EmptyState';
import { isDesktop } from './desktop/bridge';
import { connectDesktop } from './desktop/connect';
import { usePreferences } from './lib/preferences';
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

const element = document.getElementById('root');
if (!element) throw new Error('Falta el elemento #root en index.html');
const root = createRoot(element);

function Motion({ children }: { children: ReactNode }) {
  const { reduceMotion } = usePreferences();
  return <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>{children}</MotionConfig>;
}

const show = (content: ReactNode) =>
  root.render(
    <StrictMode>
      {/* Motion con animaciones de diseño (el indicador que se desliza entre las opciones del menú,
          las pestañas y los controles segmentados); sin movimiento si lo pide el sistema o el
          usuario en su perfil. */}
      <LazyMotion features={domMax} strict>
        <Motion>{content}</Motion>
      </LazyMotion>
    </StrictMode>,
  );

// En la ventana del agente las rutas van en el `#`: la página se sirve como archivo, sin un
// servidor que responda a /revision.
if (isDesktop()) {
  show(
    <div className="min-h-screen bg-page text-ink">
      <Loading message="Abriendo TimeTracker" />
    </div>,
  );
  connectDesktop().then(() => show(<RouterProvider router={createHashRouter(routes)} />));
} else {
  show(<RouterProvider router={createBrowserRouter(routes)} />);
}
