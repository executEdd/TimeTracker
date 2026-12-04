// /acceso: "Ver mi día" en la bandeja abre la web aquí con un código de un solo uso, para entrar
// con la sesión del agente sin volver a escribir la contraseña. Se canjea, se guarda la sesión
// (reemplaza a la que hubiera en este navegador) y se va a la revisión diaria.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client';
import { setSession } from '../auth/session';
import Button from '../components/ui/Button';
import EmptyState, { Loading } from '../components/ui/EmptyState';
import { codeFromHash } from '../lib/agent-access';

export default function AgentAccess() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  // En desarrollo, StrictMode corre el efecto dos veces; el código solo se puede canjear una.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = codeFromHash(window.location.hash);
    // El código no se queda en la barra de direcciones.
    window.history.replaceState(null, '', window.location.pathname);
    if (!code) {
      setFailed(true);
      return;
    }
    api.POST('/auth/web-code/exchange', { body: { code } }).then(({ data }) => {
      if (!data) {
        setFailed(true);
        return;
      }
      setSession({ token: data.access_token, user: data.user });
      navigate('/revision', { replace: true });
    });
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6 text-ink">
      {failed ? (
        <div className="flex flex-col items-center">
          <EmptyState
            title="El enlace venció"
            hint="Ábrelo otra vez con «Ver mi día» en la bandeja, o entra con tu correo y contraseña."
          />
          <Button variant="primary" onClick={() => navigate('/login', { replace: true })}>
            Entrar con contraseña
          </Button>
        </div>
      ) : (
        <Loading message="Entrando con tu sesión de la bandeja" />
      )}
    </div>
  );
}
