// Pregunta al volver de una ausencia (D2.6), dentro del panel de la bandeja: "Estuviste inactivo
// durante XX minutos. ¿Qué deseas hacer con este tiempo?" → Descartar, Mantener en la actividad
// anterior o Reasignar a llamada o reunión (con cliente y proceso).
import { isTauri } from '@tauri-apps/api/core';
import { m } from 'motion/react';
import { type FormEvent, useEffect, useState } from 'react';
import { type Catalog, commands, type IdleAsk, type IdleChoice } from '../bindings';

// En el navegador (sin Tauri) se simulan el catálogo y la respuesta para revisar el diseño.
const previewCatalog: Catalog = {
  clients: [
    { id: 'c1', name: 'BS Ecológico' },
    { id: 'c2', name: 'Luis Fernández' },
    { id: 'c3', name: 'Planeta' },
  ],
  processes: [
    { id: 'p14', name: 'Atención a cliente - Reunión' },
    { id: 'p3', name: 'Nómina' },
  ],
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Specta tipa los números de Rust (f64) como `number | null`; siempre llegan con valor.
const ms = (value: number | null) => value ?? Date.now();

/** "25 minutos", "1 minuto", "1 h 05 min". */
export function awayLength(ask: IdleAsk) {
  const minutes = Math.max(1, Math.round((ms(ask.ended_ms) - ms(ask.started_ms)) / 60_000));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

const time = (value: number | null) =>
  new Date(ms(value)).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

const option =
  'h-9 w-full rounded-lg border border-white/6 bg-raised px-3 text-left transition-colors hover:bg-raised-hover focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60';
const field =
  'h-9 w-full rounded-lg border border-white/8 bg-raised px-2 text-ink [color-scheme:dark] focus:outline-2 focus:outline-accent disabled:opacity-60';

export default function IdleQuestion({
  ask,
  onAnswered,
}: {
  ask: IdleAsk;
  onAnswered: () => void;
}) {
  const [reassigning, setReassigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(choice: IdleChoice, clientId: string | null, processId: string | null) {
    setBusy(true);
    setError(null);
    try {
      if (isTauri()) await commands.resolveIdle(choice, clientId, processId);
      else await wait(500);
      onAnswered();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'No se pudo guardar la respuesta');
    } finally {
      setBusy(false);
    }
  }

  if (reassigning) {
    return (
      <Reassign
        ask={ask}
        busy={busy}
        error={error}
        onBack={() => {
          setReassigning(false);
          setError(null);
        }}
        onSave={(clientId, processId) => answer('reassign', clientId, processId)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="mb-1 text-center">
        <p className="font-medium">Estuviste inactivo durante {awayLength(ask)}.</p>
        <p className="mt-0.5 text-ink-3 text-xs">
          ¿Qué deseas hacer con este tiempo? (de {time(ask.started_ms)} a {time(ask.ended_ms)})
        </p>
        {ask.remaining > 1 && (
          <p className="mt-0.5 text-amber-300/80 text-xs">
            {ask.remaining - 1 === 1
              ? 'Después hay otra ausencia sin responder'
              : `Después hay ${ask.remaining - 1} ausencias sin responder`}
          </p>
        )}
      </div>
      <m.button
        type="button"
        onMouseDown={noFocusOnClick}
        whileTap={{ scale: 0.98 }}
        disabled={busy}
        onClick={() => answer('discard', null, null)}
        className={option}
      >
        Descartar
      </m.button>
      <m.button
        type="button"
        onMouseDown={noFocusOnClick}
        whileTap={{ scale: 0.98 }}
        disabled={busy}
        onClick={() => answer('keep', null, null)}
        className={option}
      >
        Mantener en la actividad anterior
      </m.button>
      <m.button
        type="button"
        onMouseDown={noFocusOnClick}
        whileTap={{ scale: 0.98 }}
        disabled={busy}
        onClick={() => setReassigning(true)}
        className={option}
      >
        Reasignar a llamada o reunión
      </m.button>
      <p role="alert" className="h-4 text-center text-red-300/90 text-xs">
        {error}
      </p>
    </div>
  );
}

function Reassign({
  ask,
  busy,
  error,
  onBack,
  onSave,
}: {
  ask: IdleAsk;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (clientId: string, processId: string) => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clientId, setClientId] = useState('');
  const [processId, setProcessId] = useState('');

  useEffect(() => {
    const load = isTauri() ? commands.catalog() : wait(400).then(() => previewCatalog);
    load
      .then((loaded) => {
        setCatalog(loaded);
        // Una reunión con el cliente es lo más común: ese proceso va elegido de entrada.
        const meeting = loaded.processes.find((p) => /reuni[oó]n/i.test(p.name));
        if (meeting) setProcessId(meeting.id);
      })
      .catch((err) =>
        setLoadError(typeof err === 'string' ? err : 'No se pudo cargar la lista de clientes'),
      );
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (clientId && processId) onSave(clientId, processId);
  }

  const disabled = busy || !catalog;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="mb-1 text-center font-medium">Reasignar {awayLength(ask)}</p>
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
          onClick={onBack}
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
          {busy ? 'Guardando…' : 'Guardar'}
        </m.button>
      </div>
    </form>
  );
}
