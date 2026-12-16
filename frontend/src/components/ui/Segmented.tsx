// Opciones excluyentes en un solo control (p. ej. "Agrupar por"), en forma de cápsula. La opción
// elegida va sobre una pastilla que se desliza a la nueva al cambiar; si se cambia otra vez a medio
// camino, sigue desde donde va.
import { m } from 'motion/react';
import { useId } from 'react';
import { cx } from './cx';
import { base } from './motion';

interface Props<T extends string> {
  label: string;
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}

export default function Segmented<T extends string>({ label, items, value, onChange }: Props<T>) {
  const thumb = useId();
  return (
    <fieldset
      aria-label={label}
      className="m-0 inline-flex h-8 items-center rounded-full bg-raised p-0.5 ring-1 ring-line ring-inset"
    >
      {items.map((i) => {
        const on = i.id === value;
        return (
          <button
            key={i.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(i.id)}
            className={cx(
              'relative h-7 select-none rounded-full px-3 text-[13px] transition active:scale-[0.96]',
              on ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {on && (
              <m.span
                layoutId={thumb}
                transition={base}
                className="absolute inset-0 rounded-full bg-raised-hover shadow-[0_1px_2px_rgb(0_0_0/0.45),inset_0_1px_0_rgb(255_255_255/0.07)]"
              />
            )}
            <span className="relative">{i.label}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
