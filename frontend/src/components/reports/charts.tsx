// Piezas comunes de los reportes: formato de dinero y barras horizontales.
// Barras de un solo tono neutro, delgadas, con el valor escrito al lado; la mayor (lo que más
// importa del reporte) va en dorado. El título de cada fila hace de tooltip.
import { m } from 'motion/react';
import { formatHM } from '../../lib/time';
import EmptyState from '../ui/EmptyState';
import { base } from '../ui/motion';

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

export const formatMoney = (amount: number) => money.format(amount);

export interface BarItem {
  id: string;
  label: string;
  seconds: number;
  // Color de identidad (p. ej. el del proceso), como punto junto al nombre; nunca en la barra.
  dot?: string;
}

export function BarList({ items }: { items: BarItem[] }) {
  if (items.length === 0) return <Empty />;
  const sorted = [...items].sort((a, b) => b.seconds - a.seconds);
  const max = sorted[0].seconds || 1;
  const total = sorted.reduce((sum, i) => sum + i.seconds, 0);

  return (
    <ul className="surface-edge space-y-1 rounded-2xl border border-line bg-surface p-5">
      {sorted.map((item, index) => {
        const share = total ? Math.round((item.seconds / total) * 100) : 0;
        return (
          <li
            key={item.id}
            className="grid h-8 grid-cols-[14rem_1fr_7rem] items-center gap-4 text-sm"
            title={`${item.label}: ${formatHM(item.seconds)} h (${share} %)`}
          >
            <span className="flex items-center gap-2 truncate text-ink-2">
              {item.dot && (
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.dot }}
                />
              )}
              <span className="truncate">{item.label}</span>
            </span>
            <span className="h-2 overflow-hidden rounded-full bg-raised">
              <m.span
                className={`block h-full origin-left rounded-full ${index === 0 ? 'bg-accent' : 'bg-ink-3'}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: Math.max(0.005, item.seconds / max) }}
                transition={{ ...base, duration: 0.6, delay: Math.min(index, 6) * 0.04 }}
              />
            </span>
            <span className="text-right font-mono text-ink-2 text-xs tabular-nums">
              {formatHM(item.seconds)} h · {share} %
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Empty() {
  return <EmptyState title="Sin datos confirmados en este rango" />;
}
