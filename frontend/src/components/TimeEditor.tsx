// Editor de la duración de un bloque (H:MM). Cambiar el tiempo exige escribir el motivo.
import { type FormEvent, useState } from 'react';
import { formatHM, parseHM } from '../lib/time';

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
    <form onSubmit={submit} className="flex flex-col gap-1 text-sm">
      <div className="flex gap-1">
        <input
          aria-label="Tiempo (H:MM)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-16 rounded border px-1 py-0.5 font-mono"
        />
        <input
          aria-label="Motivo del ajuste"
          placeholder="Motivo"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-40 rounded border px-1 py-0.5"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="rounded bg-gray-900 px-2 py-0.5 text-xs text-white">
          Guardar
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-gray-500">
          Cancelar
        </button>
      </div>
    </form>
  );
}
