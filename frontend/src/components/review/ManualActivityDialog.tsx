// Actividad manual: tiempo que no capturó el agente (visitas, viajes, llamadas desde el celular).
import { type FormEvent, useState } from 'react';
import type { Client, ManualBlockInput, Process } from '../../api/provisional';
import { parseHM } from '../../lib/time';
import Button from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/controls';
import Modal, { ModalActions } from '../ui/Modal';
import ClientSelect from './ClientSelect';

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
      <form onSubmit={submit} className="space-y-4">
        <Field label="Cliente">
          <ClientSelect clients={clients} value={clientId} onChange={setClientId} />
        </Field>
        <Field label="Actividad">
          <Select value={processId} onChange={(e) => setProcessId(e.target.value)}>
            <option value="" disabled>
              Elige una actividad
            </option>
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Duración (H:MM)">
            <Input
              value={time}
              placeholder="3:00"
              onChange={(e) => setTime(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
        <Field label="Notas">
          <Textarea
            value={notes}
            rows={2}
            placeholder="Por ejemplo: visita a la Secretaría de Finanzas"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        {error && <p className="text-negative text-sm">{error}</p>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary">
            Guardar
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
