// Aviso de privacidad en el panel: se muestra después de entrar y, hasta que el usuario lo acepta,
// el agente no registra nada. También dice por qué no registra si todavía no hay aviso.
import { isTauri } from '@tauri-apps/api/core';
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { commands, events, type Notice, type PrivacyState } from '../bindings';

// En el navegador (sin Tauri), `?aviso` muestra un ejemplo para revisar el diseño.
const preview: PrivacyState = new URLSearchParams(location.search).has('aviso')
  ? {
      state: 'pending',
      notice: {
        version: 'ejemplo',
        text: 'Despacho Demo, con domicilio en Av. Reforma 1, Ciudad de México, registra el programa, la ventana, el archivo y la página que usa en la computadora o sesión donde está instalado TimeTracker, solo dentro del horario de captura, y su inactividad. Con eso y con su costo por hora mide el tiempo por cliente y proceso y calcula la rentabilidad. No toma capturas de pantalla, no registra teclas ni lee el contenido de sus archivos o mensajes. El bot de Telegram y la transcripción de notas de voz son voluntarios. Para limitar el uso de sus datos escriba a privacidad@despacho.test.',
        full_notice_url: 'https://despacho.test/aviso',
      },
    }
  : { state: 'accepted' };

/** El estado del aviso: lo pide al abrirse y luego escucha los cambios. */
export function usePrivacy() {
  const [privacy, setPrivacy] = useState<PrivacyState>(isTauri() ? { state: 'unknown' } : preview);
  useEffect(() => {
    if (!isTauri()) return;
    commands.privacyState().then(setPrivacy);
    const unlisten = events.privacyChanged.listen((e) => setPrivacy(e.payload.privacy));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  return privacy;
}

export default function PrivacyNotice({ privacy }: { privacy: PrivacyState }) {
  if (privacy.state === 'pending') {
    return <Ask key={privacy.notice.version} notice={privacy.notice} />;
  }
  return (
    <p className="px-2 pb-6 text-center text-ink-2 text-xs leading-relaxed">
      {privacy.state === 'missing'
        ? 'Falta que administración complete el aviso de privacidad en Ajustes. Mientras tanto no se registra nada.'
        : 'Consultando el aviso de privacidad del despacho. Hasta tenerlo no se registra nada.'}
    </p>
  );
}

function Ask({ notice }: { notice: Notice }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      if (isTauri()) await commands.acceptPrivacy(notice.version);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-center font-semibold">Aviso de privacidad</h2>
      {/* Con foco, para leerlo completo también con el teclado. */}
      <section
        aria-label="Texto del aviso"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: es un texto con desplazamiento.
        tabIndex={0}
        className="max-h-44 overflow-y-auto [color-scheme:dark] rounded-2xl border border-white/6 bg-raised px-3 py-2 text-ink-2 text-xs leading-relaxed focus-visible:outline-2 focus-visible:outline-accent"
      >
        {notice.text}
      </section>
      {notice.full_notice_url && (
        <button
          type="button"
          onClick={() => isTauri() && commands.openFullNotice()}
          className="self-center text-accent text-xs hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        >
          Ver el aviso integral
        </button>
      )}
      <p role="alert" className="min-h-4 text-center text-red-300/90 text-xs leading-snug">
        {error ?? ''}
      </p>
      <m.button
        type="button"
        onClick={accept}
        disabled={busy}
        whileTap={{ scale: 0.97 }}
        className="h-9 rounded-full bg-accent font-medium text-surface transition-opacity focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Leí el aviso y lo acepto'}
      </m.button>
    </div>
  );
}
