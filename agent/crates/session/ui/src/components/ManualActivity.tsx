// Actividad manual (D2.9), dentro del panel de la bandeja: cliente, proceso, fecha, duración (h:mm)
// y notas → POST /blocks. Para el trabajo que no queda en la computadora (papeles, una visita).
import { isTauri } from '@tauri-apps/api/core';
import { m } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { commands } from '../bindings';
import { useCatalog, wait } from './useCatalog';

const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();
const field =
  'h-9 w-full rounded-lg border border-white/8 bg-raised px-2 text-ink [color-scheme:dark] placeholder:text-ink-3 focus:outline-2 focus:outline-accent disabled:opacity-60';

/** Hoy en la computadora del usuario, AAAA-MM-DD. */
function localToday() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "1:30" → 5400; "45" (minutos) → 2700. `null` si no se entiende. */
export function parseDuration(text: string): number | null {
  const value = text.trim();
  const hm = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2]) * 60;
  if (/^\d{1,4}$/.test(value)) return Number(value) * 60;
  return null;
}

export function ManualForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { catalog, error: loadError } = useCatalog();
  const [clientId, setClientId] = useState('');
  const [processId, setProcessId] = useState('');
  const [date, setDate] = useState(localToday);
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seconds = parseDuration(duration);
  const durationOk = seconds !== null && seconds >= 60 && seconds <= 24 * 3600;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!clientId || !processId || !durationOk || seconds === null) {
      setError(durationOk ? 'Elige el cliente y el proceso' : 'Duración como 1:30 (h:mm)');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const activity = {
        client_id: clientId,
        process_id: processId,
        date,
        duration_seconds: seconds,
        notes: notes.trim() || null,
      };
      if (isTauri()) await commands.saveManual(activity);
      else await wait(400);
      onSaved();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'No se pudo guardar la actividad');
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || !catalog;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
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
      <div className="grid grid-cols-[1fr_5.5rem] gap-2">
        <input
          type="date"
          required
          aria-label="Fecha"
          value={date}
          max={localToday()}
          onChange={(e) => setDate(e.target.value)}
          disabled={busy}
          className={field}
        />
        <input
          required
          inputMode="numeric"
          aria-label="Duración (h:mm)"
          placeholder="h:mm"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          disabled={busy}
          className={`${field} text-center tabular-nums`}
        />
      </div>
      <input
        aria-label="Notas"
        placeholder="Notas (opcional)"
        maxLength={500}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        disabled={busy}
        className={field}
      />
      <p role="alert" className="h-4 truncate text-center text-red-300/90 text-xs">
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
          disabled={disabled || !clientId || !processId || !durationOk}
          className="h-9 rounded-lg bg-accent font-medium text-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {busy ? 'Guardando…' : 'Guardar'}
        </m.button>
      </div>
    </form>
  );
}

// La ventana `manual` ya no se usa: el formulario vive en el panel de la bandeja.
export default function ManualActivity() {
  return null;
}
