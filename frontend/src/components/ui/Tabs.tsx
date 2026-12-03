// Pestañas con subrayado dorado: la activa en texto principal y el subrayado crece al elegirla.
import { m } from 'motion/react';
import { cx } from './cx';
import { base } from './motion';

interface Props<T extends string> {
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}

export default function Tabs<T extends string>({ items, value, onChange }: Props<T>) {
  return (
    <div role="tablist" className="flex gap-6 border-line border-b">
      {items.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cx(
              'relative -mb-px h-10 text-sm transition-colors',
              active ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {t.label}
            {active && (
              <m.span
                aria-hidden
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={base}
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
