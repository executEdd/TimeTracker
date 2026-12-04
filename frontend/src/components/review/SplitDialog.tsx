// Dividir un bloque: cuánto tiempo pasa a una parte nueva y de qué cliente y proceso es.
import { type FormEvent, useState } from 'react';
import type { Block, Client, Process, SplitInput } from '../../api/types';
import { effectiveSeconds } from '../../lib/blocks';
import { formatHM, parseHM } from '../../lib/time';
import Button from '../ui/Button';
import { Field, Input, Select } from '../ui/controls';
import Modal, { ModalActions } from '../ui/Modal';
import ClientSelect from './ClientSelect';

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
  // Un bloque sin actividad detectada trae process_id null: hay que elegirla para la parte nueva.
  const [processId, setProcessId] = useState(block.process_id ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const seconds = parseHM(time);
    if (seconds === null) return setError('Escribe el tiempo como H:MM, por ejemplo 0:20');
    if (seconds >= total) return setError(`La parte nueva debe durar menos de ${formatHM(total)}`);
    if (!clientId) return setError('Elige el cliente de la parte nueva');
    if (!processId) return setError('Elige la actividad de la parte nueva');
    onSubmit({ seconds, client_id: clientId, process_id: processId });
  }

  return (
    <Modal title="Dividir bloque" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-lg bg-raised px-3 py-2 text-ink-2 text-sm">
          {block.client_name ?? 'Sin clasificar'} · {block.process_name} ·{' '}
          <span className="font-mono tabular-nums">{formatHM(total)}</span>
        </p>
        <Field label="Tiempo de la parte nueva (H:MM)">
          <Input
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-24 font-mono"
          />
        </Field>
        <Field label="Cliente">
          <ClientSelect clients={clients} value={clientId} onChange={setClientId} />
        </Field>
        <Field label="Actividad">
          <Select value={processId} onChange={(e) => setProcessId(e.target.value)}>
            {!processId && (
              <option value="" disabled>
                Elige la actividad
              </option>
            )}
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        {error && <p className="text-negative text-sm">{error}</p>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary">
            Dividir
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
