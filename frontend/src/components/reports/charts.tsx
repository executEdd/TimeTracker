// Piezas comunes de los reportes: formato de dinero y barras horizontales.
// Barras de un solo color (magnitud), delgadas, con el extremo redondeado y el valor escrito al
// lado; el título de cada barra hace de tooltip.
import { formatHM } from '../../lib/time';

// Azul de la paleta de referencia (docs de visualización): un solo tono para magnitud.
export const BAR_COLOR = '#257de0';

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
    <ul className="space-y-2">
      {sorted.map((item) => {
        const share = total ? Math.round((item.seconds / total) * 100) : 0;
        return (
          <li
            key={item.id}
            className="grid grid-cols-[12rem_1fr] items-center gap-3 text-sm"
            title={`${item.label}: ${formatHM(item.seconds)} h (${share} %)`}
          >
            <span className="flex items-center gap-2 truncate text-gray-800">
              {item.dot && (
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.dot }}
                />
              )}
              {item.label}
            </span>
            <span className="flex items-center gap-2">
              <span
                className="h-4 rounded-r"
                style={{
                  width: `${Math.max(0.5, (item.seconds / max) * 85)}%`,
                  backgroundColor: BAR_COLOR,
                }}
              />
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-gray-700">
                {formatHM(item.seconds)} h · {share} %
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Empty() {
  return <p className="py-6 text-sm text-gray-500">Sin datos confirmados en este rango.</p>;
}
