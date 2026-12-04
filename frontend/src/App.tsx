// Armazón de la app: menú lateral fijo y la sección activa, que entra con un fundido corto. Con IA
// configurada (decisión 010), Conti flota abajo a la derecha en todas las secciones.
import { m } from 'motion/react';
import { Outlet, useLocation } from 'react-router';
import ContiChat from './components/ai/ContiChat';
import Sidebar from './components/layout/Sidebar';
import { rise } from './components/ui/motion';
import { useAiEnabled } from './lib/ai';

export default function App() {
  const { pathname } = useLocation();
  const aiEnabled = useAiEnabled();

  return (
    <div className="min-h-screen bg-page text-ink">
      <Sidebar />
      <main className="pl-58">
        <m.div key={pathname} {...rise} className="mx-auto max-w-[1440px] px-8 py-8">
          <Outlet />
        </m.div>
      </main>
      {aiEnabled && <ContiChat />}
    </div>
  );
}
