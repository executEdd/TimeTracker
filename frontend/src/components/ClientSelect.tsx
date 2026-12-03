// Selector de cliente. Sin cliente se ve en ámbar como "Sin clasificar". Al escribir con el
// selector enfocado, el navegador salta al cliente que empieza con esas letras.
import type { Client } from '../api/provisional';

interface Props {
  clients: Client[];
  value: string | null;
  disabled?: boolean;
  // En una tabla toma forma de píldora, como el resto de sus controles.
  pill?: boolean;
  onChange: (clientId: string) => void;
}

export default function ClientSelect({ clients, value, disabled, pill, onChange }: Props) {
  const unclassified = value === null;
  const shape = pill ? 'h-8 rounded-full px-3' : 'rounded px-2 py-1';
  const tone = unclassified
    ? 'border-amber-400 bg-amber-50 font-medium text-amber-800'
    : pill
      ? 'border-[#171717]/10 bg-white/80'
      : 'bg-white';
  return (
    <select
      aria-label="Cliente"
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full border text-sm ${shape} ${tone}`}
    >
      {unclassified && (
        <option value="" disabled>
          Sin clasificar
        </option>
      )}
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
