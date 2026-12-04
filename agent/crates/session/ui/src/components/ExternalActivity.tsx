// Botones rápidos (D2.7), dentro del panel de la bandeja: Reunión, Llamada y Visita de autoridad.
// Al empezar se elige el cliente; mientras dura, la captura está en pausa y el panel muestra
// "En reunión con X · 00:12:30" con el botón Terminar.
import { isTauri } from '@tauri-apps/api/core';
import { m } from 'motion/react';
import { type FormEvent, useEffect, useState } from 'react';
import { commands, type ExternalKind, type ExternalNow, events } from '../bindings';
import { processMatching, useCatalog, wait } from './useCatalog';

export const externalLabel: Record<ExternalKind, string> = {
  meeting: 'Reunión',
  call: 'Llamada',
  authority: 'Visita de autoridad',
};

const runningLabel: Record<ExternalKind, string> = {
  meeting: 'En reunión con',
  call: 'En llamada con',
  authority: 'Visita de autoridad de',
};

// Cuando el usuario lleva 5 min usando la computadora durante la actividad (`back_since_ms`).
export const stillThereLabel: Record<ExternalKind, string> = {
  meeting: '¿Sigues en la reunión?',
  call: '¿Sigues en la llamada?',
  authority: '¿Sigue la visita de autoridad?',
};

const hourOf = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

// Proceso elegido de entrada: atención a cliente para reunión y llamada; medios de defensa para
// la visita de la autoridad. El usuario lo puede cambiar.
const defaultProcess: Record<ExternalKind, RegExp> = {
  meeting: /reuni[oó]n/i,
  call: /reuni[oó]n/i,
  authority: /defensa/i,
};

// En el navegador, `?externo` muestra una reunión en curso de 12 minutos, y `?externo=volvio`
// la pregunta de si sigue en ella.
const previewParam = new URLSearchParams(location.search).get('externo');
const previewRunning: ExternalNow | null =
  previewParam === null
    ? null
    : {
        kind: 'meeting',
        client_name: 'BS Ecológico',
        started_ms: Date.now() - 12 * 60_000,
        back_since_ms: previewParam === 'volvio' ? Date.now() - 5 * 60_000 : null,
      };

/** La actividad externa en curso: la pide al abrirse y luego escucha los cambios. */
export function useExternal() {
  const [running, setRunning] = useState<ExternalNow | null>(isTauri() ? null : previewRunning);
  useEffect(() => {
    if (!isTauri()) return;
    commands.currentExternal().then(setRunning);
    const unlisten = events.externalChanged.listen((e) => setRunning(e.payload.running ?? null));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  return [running, setRunning] as const;
}

const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();
const field =
  'h-9 w-full rounded-lg border border-white/8 bg-raised px-2 text-ink [color-scheme:dark] focus:outline-2 focus:outline-accent disabled:opacity-60';

const message = (err: unknown, fallback: string) => (typeof err === 'string' ? err : fallback);

/** Elegir cliente y proceso para empezar. */
export function ExternalStart({
  kind,
  onStarted,
  onCancel,
}: {
  kind: ExternalKind;
  onStarted: (running: ExternalNow) => void;
  onCancel: () => void;
}) {
  const { catalog, error: loadError } = useCatalog();
  const [clientId, setClientId] = useState('');
  const [processId, setProcessId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (catalog) setProcessId(processMatching(catalog, defaultProcess[kind]));
  }, [catalog, kind]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const client = catalog?.clients.find((c) => c.id === clientId);
    if (!client || !processId) return;
    setBusy(true);
    setError(null);
    try {
      const running = isTauri()
        ? await commands.startExternal(kind, client.id, client.name, processId)
        : await wait(300).then(
            (): ExternalNow => ({ kind, client_name: client.name, started_ms: Date.now() }),
          );
      onStarted(running);
    } catch (err) {
      setError(message(err, 'No se pudo empezar'));
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || !catalog;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="mb-1 text-center font-medium">{externalLabel[kind]}</p>
      <select
        required
        aria-label="Cliente"
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
        disabled={disabled}
        className={field}
      >
        <option value="" disabled>
          {catalog ? 'Cliente' : 'Cargando clientes…'}
        </option>
        {catalog?.clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        required
        aria-label="Proceso"
        value={processId}
        onChange={(e) => setProcessId(e.target.value)}
        disabled={disabled}
        className={field}
      >
        <option value="" disabled>
          Proceso
        </option>
        {catalog?.processes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <p role="alert" className="h-4 text-center text-red-300/90 text-xs">
        {loadError ?? error}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onMouseDown={noFocusOnClick}
          onClick={onCancel}
          disabled={busy}
          className="h-9 rounded-lg text-ink-2 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
        >
          Volver
        </button>
        <m.button
          type="submit"
          whileTap={{ scale: 0.97 }}
          disabled={disabled || !clientId || !processId}
          className="h-9 rounded-lg bg-accent font-medium text-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {busy ? 'Empezando…' : 'Empezar'}
        </m.button>
      </div>
    </form>
  );
}

/**
 * "En reunión con X", el cronómetro y Terminar. Si el usuario volvió a usar la computadora,
 * pregunta si sigue: "Sí, sigo" o "Terminó a las 11:42" (la hora en que volvió).
 */
export function ExternalRunning({
  running,
  clock,
  onFinished,
}: {
  running: ExternalNow;
  clock: string;
  onFinished: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backSince = running.back_since_ms ?? null;

  async function finish(atReturn: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (!isTauri()) await wait(300);
      else if (atReturn) await commands.answerExternalCheck(false);
      else await commands.finishExternal();
      onFinished();
    } catch (err) {
      setError(message(err, 'No se pudo guardar la actividad'));
    } finally {
      setBusy(false);
    }
  }

  async function stillThere() {
    setBusy(true);
    setError(null);
    try {
      // El agente avisa con `externalChanged` y la pregunta se quita sola.
      if (isTauri()) await commands.answerExternalCheck(true);
    } catch (err) {
      setError(message(err, 'No se pudo responder'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-xl border border-white/6 bg-raised px-4 py-3 text-center">
        <p className="text-ink-3 text-xs">{runningLabel[running.kind]}</p>
        <p className="mt-0.5 truncate font-medium">{running.client_name}</p>
        <p className="mt-2 font-mono text-accent text-lg tabular-nums">{clock}</p>
      </div>
      {backSince !== null ? (
        <>
          <p role="status" className="text-center text-sm">
            <span className="font-medium">{stillThereLabel[running.kind]}</span>{' '}
            <span className="text-ink-3">Usas la computadora desde las {hourOf(backSince)}.</span>
          </p>
          <div className="flex flex-col gap-2">
            <m.button
              type="button"
              onMouseDown={noFocusOnClick}
              whileTap={{ scale: 0.97 }}
              disabled={busy}
              onClick={() => finish(true)}
              className="h-9 rounded-lg bg-accent font-medium text-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
            >
              {busy ? 'Guardando…' : `Terminó a las ${hourOf(backSince)}`}
            </m.button>
            <m.button
              type="button"
              onMouseDown={noFocusOnClick}
              whileTap={{ scale: 0.97 }}
              disabled={busy}
              onClick={stillThere}
              className="h-9 rounded-lg border border-white/8 bg-raised font-medium focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
            >
              Sí, sigo
            </m.button>
          </div>
        </>
      ) : (
        <m.button
          type="button"
          onMouseDown={noFocusOnClick}
          whileTap={{ scale: 0.97 }}
          disabled={busy}
          onClick={() => finish(false)}
          className="h-9 rounded-lg bg-accent font-medium text-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {busy ? 'Guardando…' : 'Terminar'}
        </m.button>
      )}
      <p role="alert" className="h-4 text-center text-red-300/90 text-xs">
        {error}
      </p>
    </div>
  );
}

// La ventana `external` ya no se usa: los botones rápidos viven en el panel de la bandeja.
export default function ExternalActivity() {
  return null;
}
