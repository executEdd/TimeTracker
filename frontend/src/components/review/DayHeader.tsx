// Encabezado de la revisión: el día (con flechas para el anterior y el siguiente) y cuánto se
// lleva frente a la jornada, en grande, con una barra fina en dorado. Lo sin clasificar, en ámbar.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { m } from 'motion/react';
import { formatHM } from '../../lib/time';
import { Input } from '../ui/controls';
import IconButton from '../ui/IconButton';
import { base } from '../ui/motion';

interface Props {
  date: string;
  onDateChange: (date: string) => void;
  totalSeconds: number;
  workdaySeconds: number;
  unclassified: number;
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
}: Props) {
  const progress = Math.min(100, (totalSeconds / workdaySeconds) * 100);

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
        <div className="h-1 overflow-hidden rounded-full bg-raised">
          <m.div
            className="h-full origin-left rounded-full bg-accent"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress / 100 }}
            transition={{ ...base, duration: 0.6 }}
          />
        </div>
      </div>
    </header>
  );
}
