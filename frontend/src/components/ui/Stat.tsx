// Cifra con su etiqueta (Horas, Ingreso…). `tone` colorea solo cuando el signo importa.
// `detail` es una línea chica debajo (p. ej. la comparación con el periodo anterior).
import { cx } from './cx';

type Tone = 'positive' | 'negative';

interface Props {
  label: string;
  value: string;
  tone?: Tone;
  detail?: string;
  detailTone?: Tone;
}

const toneClass = (tone: Tone | undefined, neutral: string) =>
  tone === 'negative' ? 'text-negative' : tone === 'positive' ? 'text-positive' : neutral;

export default function Stat({ label, value, tone, detail, detailTone }: Props) {
  return (
    <div className="surface-edge rounded-2xl border border-line bg-surface px-5 py-4">
      <div className="text-ink-3 text-xs">{label}</div>
      <div
        className={cx(
          'mt-2 font-semibold text-[28px] tabular-nums leading-none tracking-[-0.02em]',
          toneClass(tone, 'text-ink'),
        )}
      >
        {value}
      </div>
      {detail && (
        <div className={cx('mt-2 text-xs tabular-nums', toneClass(detailTone, 'text-ink-3'))}>
          {detail}
        </div>
      )}
    </div>
  );
}
