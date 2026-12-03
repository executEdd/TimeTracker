// Lista editable de textos como chips: Enter o coma agrega, × quita. Lo escrito sin Enter se agrega
// al salir del campo, para no perderlo al guardar.
import { type KeyboardEvent, useId, useState } from 'react';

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
    <div className="space-y-1 text-sm">
      <label htmlFor={id} className="text-xs text-gray-600">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-1 rounded border px-2 py-1">
        {values.map((v) => (
          <span key={v} className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5">
            <span className="font-mono text-xs">{v}</span>
            <button
              type="button"
              aria-label={`Quitar ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="text-gray-500 hover:text-gray-900"
            >
              ×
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
          className="min-w-24 flex-1 py-0.5 outline-none"
        />
      </div>
    </div>
  );
}

// Chips solo de lectura, para las tablas.
export function Chips({ values }: { values: string[] }) {
  if (values.length === 0) return <span className="text-gray-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {values.map((v) => (
        <span key={v} className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-xs">
          {v}
        </span>
      ))}
    </span>
  );
}
