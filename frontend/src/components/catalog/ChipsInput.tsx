// Lista editable de textos como etiquetas: Enter o coma agrega, la X quita. Lo escrito sin Enter se
// agrega al salir del campo, para no perderlo al guardar.
import { X } from 'lucide-react';
import { type KeyboardEvent, useId, useState } from 'react';
import Badge from '../ui/Badge';

interface Props {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}

export default function ChipsInput({ label, values, onChange, placeholder }: Props) {
  const [text, setText] = useState('');
  const id = useId();

  function add() {
    const value = text.trim();
    setText('');
    if (value && !values.some((v) => v.toLowerCase() === value.toLowerCase()))
      onChange([...values, value]);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-ink-2 text-xs">
        {label}
      </label>
      <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-lg border border-line bg-raised px-2 py-1 transition-colors focus-within:border-accent/60 hover:border-line-strong">
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex h-6 items-center gap-1 rounded-md bg-raised-hover pr-1 pl-2 font-mono text-ink-2 text-xs"
          >
            {v}
            <button
              type="button"
              aria-label={`Quitar ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="grid size-4 place-items-center rounded text-ink-3 hover:text-ink"
            >
              <X size={12} strokeWidth={2} />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={add}
          placeholder={values.length ? '' : placeholder}
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-ink text-sm outline-none placeholder:text-ink-3"
        />
      </div>
    </div>
  );
}

// Etiquetas solo de lectura, para las tablas.
export function Chips({ values }: { values: string[] }) {
  if (values.length === 0) return <span className="text-ink-3">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {values.map((v) => (
        <Badge key={v} mono>
          {v}
        </Badge>
      ))}
    </span>
  );
}
