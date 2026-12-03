// Dividir un bloque: cuánto tiempo pasa a una parte nueva y de qué cliente y proceso es.
import { type FormEvent, useState } from 'react';
import type { Block, Client, Process, SplitInput } from '../api/provisional';
import { effectiveSeconds } from '../lib/blocks';
import { formatHM, parseHM } from '../lib/time';
import ClientSelect from './ClientSelect';
import Modal from './Modal';

interface Props {
  block: Block;
  clients: Client[];
  processes: Process[];
  onSubmit: (input: SplitInput) => void;
  onClose: () => void;
}

export default function SplitDialog({ block, clients, processes, onSubmit, onClose }: Props) {
  const total = effectiveSeconds(block);
  const [time, setTime] = useState(formatHM(Math.round(total / 2)));
  const [clientId, setClientId] = useState<string | null>(null);
  const [processId, setProcessId] = useState(block.process_id);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const seconds = parseHM(time);
    if (seconds === null) return setError('Escribe el tiempo como H:MM, por ejemplo 0:20');
    if (seconds >= total) return setError(`La parte nueva debe durar menos de ${formatHM(total)}`);
    if (!clientId) return setError('Elige el cliente de la parte nueva');
    onSubmit({ seconds, client_id: clientId, process_id: processId });
  }

  return (
    <Modal title="Dividir bloque" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <p className="text-gray-600">
          {block.client_name ?? 'Sin clasificar'} · {block.process_name} · {formatHM(total)}
        </p>
        <label className="block space-y-1">
          <span className="text-gray-700">Tiempo de la parte nueva (H:MM)</span>
          <input
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-24 rounded border px-2 py-1 font-mono"
          />
        </label>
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
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-gray-600">
            Cancelar
          </button>
          <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-white">
            Dividir
          </button>
        </div>
      </form>
    </Modal>
  );
}
