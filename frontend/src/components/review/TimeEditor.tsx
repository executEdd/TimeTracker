// Editor de la duración de un bloque (H:MM). Cambiar el tiempo exige escribir el motivo.
import { type FormEvent, useState } from 'react';
import { formatHM, parseHM } from '../../lib/time';
import Button from '../ui/Button';
import { Input } from '../ui/controls';

interface Props {
  seconds: number;
  onSave: (seconds: number, reason: string) => void;
  onCancel: () => void;
}

export default function TimeEditor({ seconds, onSave, onCancel }: Props) {
  const [text, setText] = useState(formatHM(seconds));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseHM(text);
    if (value === null) return setError('Escribe el tiempo como H:MM, por ejemplo 1:05');
    if (!reason.trim()) return setError('Escribe el motivo del ajuste');
    onSave(value, reason.trim());
  }

  return (
    <form onSubmit={submit} className="flex w-60 flex-col gap-2">
      <div className="flex gap-2">
        <Input
          aria-label="Tiempo (H:MM)"
          value={text}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          className="h-8 w-16 font-mono"
        />
        <Input
          aria-label="Motivo del ajuste"
          placeholder="Motivo"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-8 min-w-0 flex-1"
        />
      </div>
      {error && <p className="text-negative text-xs">{error}</p>}
      <div className="flex gap-1">
        <Button type="submit" variant="primary" size="sm">
          Guardar
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
