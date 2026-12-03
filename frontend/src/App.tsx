// Armazón de la app: menú lateral fijo y la sección activa, que entra con un fundido corto.
import { m } from 'motion/react';
import { Outlet, useLocation } from 'react-router';
import Sidebar from './components/layout/Sidebar';
import { rise } from './components/ui/motion';

export default function App() {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-page text-ink">
      <Sidebar />
      <main className="pl-58">
        <m.div key={pathname} {...rise} className="mx-auto max-w-[1440px] px-8 py-8">
          <Outlet />
        </m.div>
      </main>
    </div>
  );
}
