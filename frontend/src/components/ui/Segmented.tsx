// Opciones excluyentes en un solo control (p. ej. "Agrupar por").
import { cx } from './cx';

interface Props<T extends string> {
  label: string;
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}

export default function Segmented<T extends string>({ label, items, value, onChange }: Props<T>) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 inline-flex rounded-lg border border-line bg-raised p-0.5"
    >
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          aria-pressed={i.id === value}
          onClick={() => onChange(i.id)}
          className={cx(
            'h-8 rounded-md px-3 text-sm transition-colors',
            i.id === value ? 'bg-raised-hover text-ink' : 'text-ink-3 hover:text-ink-2',
          )}
        >
          {i.label}
        </button>
      ))}
    </fieldset>
  );
}
