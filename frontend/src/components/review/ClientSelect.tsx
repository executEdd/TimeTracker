// Selector de cliente. Sin cliente se marca en ámbar como "Sin clasificar" (lo que falta revisar).
// Al escribir con el selector enfocado, el navegador salta al cliente que empieza con esas letras.
import type { Client } from '../../api/provisional';
import { Select } from '../ui/controls';
import { cx } from '../ui/cx';

interface Props {
  clients: Client[];
  value: string | null;
  disabled?: boolean;
  onChange: (clientId: string) => void;
}

export default function ClientSelect({ clients, value, disabled, onChange }: Props) {
  const unclassified = value === null;
  return (
    <Select
      aria-label="Cliente"
      value={value ?? ''}
      disabled={disabled}
      data-unclassified={unclassified || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={cx('w-full', unclassified && 'border-warn/50 text-warn hover:border-warn/70')}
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
    </Select>
  );
}
