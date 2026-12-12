// Armazón de la app: menú lateral fijo y la sección activa, que entra con un fundido corto. Con IA
// configurada (decisión 010), Conti flota abajo a la derecha en todas las secciones. Si el usuario no
// ha aceptado el aviso de privacidad vigente, se lo muestra en su lugar.
import { events } from '@agent/bindings';
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { api } from './api/client';
import type { PrivacyStatus } from './api/types';
import { getSession, isAdmin } from './auth/session';
import AiWelcome from './components/ai/AiWelcome';
import ContiChat from './components/ai/ContiChat';
import Sidebar from './components/layout/Sidebar';
import PrivacyNotice from './components/privacy/PrivacyNotice';
import { rise } from './components/ui/motion';
import { isDesktop } from './desktop/bridge';
import { startAi, useAiEnabled, useAiStatus } from './lib/ai';
import { loadAvatar } from './lib/avatar';
import { loadPreferences, usePreferences } from './lib/preferences';
import { aiWelcomeSeen } from './lib/welcome';

export default function App() {
  const { pathname } = useLocation();
  const aiEnabled = useAiEnabled();
  const { showConti } = usePreferences();
  const aiStatus = useAiStatus();
  const [aiWelcome, setAiWelcome] = useState(true);
  const [privacy, setPrivacy] = useState<PrivacyStatus | null>(null);

  useEffect(() => {
    loadPreferences();
    loadAvatar();
    startAi();
  }, []);

  useEffect(() => {
    // Sin conexión no hay nada que mostrar: cada sección ya lo dice.
    const load = () =>
      api
        .GET('/me/privacy')
        .then(({ data }) => data && setPrivacy(data))
        .catch(() => {});
    load();
    if (!isDesktop()) return;
    // En el agente, el aviso también se puede aceptar en la bandeja.
    const unlisten = events.privacyChanged.listen(load);
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  if (privacy?.notice && !privacy.accepted_at) {
    return <PrivacyNotice notice={privacy.notice} onChange={setPrivacy} />;
  }

  const user = getSession()?.user;
  if (aiWelcome && aiStatus === false && user && isAdmin(user) && !aiWelcomeSeen(user.id)) {
    return <AiWelcome userId={user.id} onDone={() => setAiWelcome(false)} />;
  }

  return (
    <div className="min-h-screen bg-page text-ink">
      <Sidebar />
      <main className="pl-58">
        <m.div key={pathname} {...rise} className="mx-auto max-w-[1440px] px-8 py-8">
          <Outlet />
        </m.div>
      </main>
      {aiEnabled && showConti && <ContiChat />}
    </div>
  );
}
