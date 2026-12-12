// Armazón de la app: menú lateral fijo y la sección activa, que entra con un fundido corto. Con IA
// configurada (decisión 010), Conti flota abajo a la derecha en todas las secciones. Si el usuario no
// ha aceptado el aviso de privacidad vigente, se lo muestra en su lugar.
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { api } from './api/client';
import type { PrivacyStatus } from './api/types';
import ContiChat from './components/ai/ContiChat';
import Sidebar from './components/layout/Sidebar';
import PrivacyNotice from './components/privacy/PrivacyNotice';
import { rise } from './components/ui/motion';
import { useAiEnabled } from './lib/ai';

export default function App() {
  const { pathname } = useLocation();
  const aiEnabled = useAiEnabled();
  const [privacy, setPrivacy] = useState<PrivacyStatus | null>(null);

  useEffect(() => {
    // Sin conexión no hay nada que mostrar: cada sección ya lo dice.
    api
      .GET('/me/privacy')
      .then(({ data }) => data && setPrivacy(data))
      .catch(() => {});
  }, []);

  if (privacy?.notice && !privacy.accepted_at) {
    return <PrivacyNotice notice={privacy.notice} onChange={setPrivacy} />;
  }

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
