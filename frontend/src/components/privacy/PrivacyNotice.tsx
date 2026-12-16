// Aviso de privacidad al entrar: ocupa la pantalla hasta que el usuario acepta la versión vigente.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../api/client';
import type { PrivacyNotice as Notice, PrivacyStatus } from '../../api/types';
import { clearSession } from '../../auth/session';
import { isDesktop, privacyAccepted } from '../../desktop/bridge';
import Alert from '../ui/Alert';
import Button from '../ui/Button';

interface Props {
  notice: Notice;
  onChange: (status: PrivacyStatus) => void;
}

export default function PrivacyNotice({ notice, onChange }: Props) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setPending(true);
    setError(null);
    const { data, response } = await api.POST('/me/privacy', {
      body: { version: notice.version },
    });
    setPending(false);
    if (data) {
      onChange(data);
      // La bandeja empieza a registrar sin esperar a su siguiente revisión.
      if (isDesktop()) await privacyAccepted();
    } else if (response.status === 409) {
      // El despacho lo cambió mientras se leía.
      const { data: current } = await api.GET('/me/privacy');
      if (current) onChange(current);
      setError('El aviso cambió. Léelo otra vez.');
    } else {
      setError('No se pudo guardar. Inténtalo otra vez.');
    }
  }

  function logout() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6 text-ink">
      <section className="surface-edge w-full max-w-xl space-y-5 rounded-3xl border border-line bg-surface p-8">
        <h1 className="font-semibold text-2xl tracking-[-0.02em]">Aviso de privacidad</h1>
        <p className="text-ink-2 text-sm leading-relaxed">{notice.text}</p>
        {notice.full_notice_url && (
          <a
            href={notice.full_notice_url}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-accent text-sm hover:underline"
          >
            Ver el aviso integral
          </a>
        )}
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-3 border-line border-t pt-5">
          {/* En el agente, la sesión se cierra desde la bandeja. */}
          {!isDesktop() && (
            <Button variant="ghost" onClick={logout}>
              Salir
            </Button>
          )}
          <Button variant="primary" onClick={accept} disabled={pending}>
            {pending ? 'Guardando…' : 'Leí el aviso y lo acepto'}
          </Button>
        </div>
      </section>
    </div>
  );
}
