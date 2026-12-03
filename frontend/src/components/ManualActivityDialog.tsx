// Actividad manual: tiempo que no capturó el agente (visitas, viajes, llamadas desde el celular).
import { type FormEvent, useState } from 'react';
import type { Client, ManualBlockInput, Process } from '../api/provisional';
import { parseHM } from '../lib/time';
import ClientSelect from './ClientSelect';
import Modal from './Modal';

interface Props {
  date: string;
  clients: Client[];
  processes: Process[];
  onSubmit: (input: ManualBlockInput) => void;
  onClose: () => void;
}

export default function ManualActivityDialog({
  date: initialDate,
  clients,
  processes,
  onSubmit,
  onClose,
}: Props) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [processId, setProcessId] = useState('');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const seconds = parseHM(time);
    if (!clientId) return setError('Elige el cliente');
    if (!processId) return setError('Elige la actividad');
    if (!date) return setError('Elige la fecha');
    if (seconds === null) return setError('Escribe la duración como H:MM, por ejemplo 3:00');
    onSubmit({ client_id: clientId, process_id: processId, date, seconds, notes });
  }

  return (
    <Modal title="Actividad manual" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="space-y-1">
          <span className="text-gray-700">Cliente</span>
          <ClientSelect clients={clients} value={clientId} onChange={setClientId} />
        </div>
        <label className="block space-y-1">
          <span className="text-gray-700">Actividad</span>
          <select
            value={processId}
            onChange={(e) => setProcessId(e.target.value)}
            className="w-full rounded border bg-white px-2 py-1"
          >
            <option value="" disabled>
              Elige una actividad
            </option>
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-3">
          <label className="block space-y-1">
            <span className="text-gray-700">Fecha</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded border px-2 py-1"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-gray-700">Duración (H:MM)</span>
            <input
              value={time}
              placeholder="3:00"
              onChange={(e) => setTime(e.target.value)}
              className="w-24 rounded border px-2 py-1 font-mono"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-gray-700">Notas</span>
          <textarea
            value={notes}
            rows={2}
            placeholder="Por ejemplo: visita a la Secretaría de Finanzas"
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded border px-2 py-1"
          />
        </label>
        {error && <p className="text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-gray-600">
            Cancelar
          </button>
          <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-white">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
