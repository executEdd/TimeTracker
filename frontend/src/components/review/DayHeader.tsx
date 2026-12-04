// Encabezado de la revisión: el día (con flechas para el anterior y el siguiente) y cuánto se
// lleva frente a la jornada, en grande. Lo sin clasificar, en ámbar. El detalle por bloque va en
// la línea de la jornada (DayTimeline), debajo.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatHM } from '../../lib/time';
import { Input } from '../ui/controls';
import IconButton from '../ui/IconButton';

interface Props {
  date: string;
  onDateChange: (date: string) => void;
  totalSeconds: number;
  workdaySeconds: number;
  unclassified: number;
  /** Junto a la fecha: el selector de la vista de la línea de la jornada. */
  actions?: ReactNode;
}

// Suma días a una fecha YYYY-MM-DD sin pasar por la zona horaria del navegador.
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function DayHeader({
  date,
  onDateChange,
  totalSeconds,
  workdaySeconds,
  unclassified,
  actions,
}: Props) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6">
      <div className="space-y-3">
        <h1 className="font-medium text-2xl">Revisión diaria</h1>
        <div className="flex items-center gap-1">
          <IconButton
            icon={ChevronLeft}
            label="Día anterior"
            onClick={() => onDateChange(shift(date, -1))}
          />
          <Input
            type="date"
            aria-label="Fecha"
            value={date}
            onChange={(e) => e.target.value && onDateChange(e.target.value)}
            className="h-8"
          />
          <IconButton
            icon={ChevronRight}
            label="Día siguiente"
            onClick={() => onDateChange(shift(date, 1))}
          />
          {actions && <div className="ml-3">{actions}</div>}
        </div>
      </div>

      <div className="w-72 space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-ink-3 text-xs">Total del día</span>
          {unclassified > 0 && (
            <span className="flex items-center gap-1.5 text-warn text-xs">
              <span className="size-1.5 rounded-full bg-warn" />
              {unclassified} sin clasificar
            </span>
          )}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-medium text-[32px] tabular-nums leading-none">
            {formatHM(totalSeconds)}
          </span>
          <span className="text-ink-3 text-sm tabular-nums">de {formatHM(workdaySeconds)}</span>
        </div>
      </div>
    </header>
  );
}
