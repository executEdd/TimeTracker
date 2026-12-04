// Cifra con su etiqueta (Horas, Ingreso…). `tone` colorea solo cuando el signo importa.
import { cx } from './cx';

interface Props {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}

export default function Stat({ label, value, tone }: Props) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4">
      <div className="text-ink-3 text-xs">{label}</div>
      <div
        className={cx(
          'mt-2 font-medium text-[28px] tabular-nums leading-none',
          tone === 'negative'
            ? 'text-negative'
            : tone === 'positive'
              ? 'text-positive'
              : 'text-ink',
        )}
      >
        {value}
      </div>
    </div>
  );
}
