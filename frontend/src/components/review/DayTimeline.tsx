// Línea de la jornada en la revisión diaria: una barra con un tramo por bloque, del ancho de su
// tiempo y del color de su proceso, contra la jornada de Ajustes. Debajo, cada tramo lleva su
// tiempo, su porcentaje de la jornada y "Cliente · Proceso", en dos filas alternadas para que no
// se encimen. Los bloques no traen hora, así que el orden es de mayor a menor tiempo.
import { m } from 'motion/react';
import { useState } from 'react';
import type { Block } from '../../api/types';
import { effectiveSeconds } from '../../lib/blocks';
import { formatHM } from '../../lib/time';
import { ease } from '../ui/motion';

// Para llevar etiqueta, un tramo necesita medir al menos MIN_SEGMENT (en % de la barra) y su
// etiqueta tener MIN_LABEL de espacio; los demás solo la muestran al pasar el mouse.
const MIN_SEGMENT = 2;
const MIN_LABEL = 7;
// Espacio de la fila de abajo que se reserva a la derecha para "Jornada".
const END_LABEL = 12;
// Color de lo sin clasificar (--color-warn).
const WARN = 'var(--color-warn)';

export interface Segment {
  block: Block;
  seconds: number;
  /** Inicio y ancho, en % de la barra. */
  start: number;
  width: number;
  /** % de la jornada. */
  percent: number;
  /** Fila de la etiqueta (0 arriba, 1 abajo) y su ancho disponible en %; 0 = sin etiqueta. */
  row: 0 | 1;
  labelWidth: number;
}

/** Tramos de la barra. Si el día pasa de la jornada, la barra se estira hasta el total. */
export function layoutTimeline(blocks: Block[], workdaySeconds: number) {
  const items = blocks
    .filter((b) => b.status !== 'DISCARDED' && effectiveSeconds(b) > 0)
    .sort((a, b) => effectiveSeconds(b) - effectiveSeconds(a));
  const total = items.reduce((sum, b) => sum + effectiveSeconds(b), 0);
  const scale = Math.max(workdaySeconds, total, 1);

  let at = 0;
  const starts = items.map((b) => {
    const start = (at / scale) * 100;
    at += effectiveSeconds(b);
    return start;
  });
  const widths = items.map((b) => (effectiveSeconds(b) / scale) * 100);
  // Solo los tramos que se alcanzan a ver llevan etiqueta; las filas alternan entre ellos.
  const labeled = items.map((_, i) => i).filter((i) => widths[i] >= MIN_SEGMENT);
  const segments: Segment[] = items.map((block, i) => {
    const seconds = effectiveSeconds(block);
    const order = labeled.indexOf(i);
    const row = (Math.max(order, 0) % 2) as 0 | 1;
    // Hasta donde empieza la siguiente etiqueta de la misma fila.
    const next = labeled[order + 2];
    const end = next !== undefined ? starts[next] : row === 1 ? 100 - END_LABEL : 100;
    const room = end - starts[i] - 1;
    return {
      block,
      seconds,
      start: starts[i],
      width: widths[i],
      percent: Math.round((seconds / workdaySeconds) * 100),
      row,
      labelWidth: order >= 0 && room >= MIN_LABEL ? room : 0,
    };
  });
  return {
    segments,
    totalSeconds: total,
    /** Dónde termina la jornada en la barra (< 100 si el día se pasó). */
    workdayAt: (workdaySeconds / scale) * 100,
    remainingSeconds: Math.max(0, workdaySeconds - total),
  };
}

const colorOf = (block: Block) => (block.client_id === null ? WARN : block.process_color);
// Igual que la tabla: sin cliente es "Sin clasificar" y sin proceso, "Sin actividad".
const nameOf = (block: Block) =>
  `${block.client_name ?? 'Sin clasificar'} · ${block.process_id === null ? 'Sin actividad' : block.process_name}`;

export default function DayTimeline({
  blocks,
  workdaySeconds,
}: {
  blocks: Block[];
  workdaySeconds: number;
}) {
  const { segments, totalSeconds, workdayAt, remainingSeconds } = layoutTimeline(
    blocks,
    workdaySeconds,
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const filled = segments.reduce((sum, s) => sum + s.width, 0);
  const dim = (id: string) => (hovered && hovered !== id ? 0.35 : 1);

  return (
    <section aria-label="Línea de la jornada" className="space-y-3">
      {/* Barra: los tramos se revelan de izquierda a derecha y se deslizan al actualizarse. */}
      <div className="relative h-9 overflow-hidden rounded-full bg-raised">
        <m.div
          className="absolute inset-0"
          initial={{ clipPath: 'inset(0 100% 0 0)' }}
          animate={{ clipPath: 'inset(0 0% 0 0)' }}
          transition={{ duration: 0.9, ease }}
        >
          {segments.map((s) => (
            <m.div
              key={s.block.id}
              title={`${nameOf(s.block)} · ${formatHM(s.seconds)}`}
              onMouseEnter={() => setHovered(s.block.id)}
              onMouseLeave={() => setHovered(null)}
              className="absolute inset-y-0 border-page border-r-2 bg-linear-to-b from-white/15 to-transparent transition-opacity"
              style={{ backgroundColor: colorOf(s.block), opacity: dim(s.block.id) }}
              initial={false}
              animate={{ left: `${s.start}%`, width: `${s.width}%` }}
              transition={{ duration: 0.5, ease }}
            />
          ))}
        </m.div>

        {/* Lo que falta para la jornada, dentro de la parte vacía. */}
        {remainingSeconds > 0 && 100 - filled >= 14 && (
          <span
            className="absolute inset-y-0 grid place-items-center text-ink-3 text-xs"
            style={{ left: `${filled}%`, right: 0 }}
          >
            Faltan {formatHM(remainingSeconds)}
          </span>
        )}

        {/* Si el día se pasó de la jornada, una marca donde termina. */}
        {workdayAt < 100 && (
          <span
            title={`Jornada de ${formatHM(workdaySeconds)}`}
            className="absolute inset-y-0 w-0.5 bg-ink"
            style={{ left: `${workdayAt}%` }}
          />
        )}
      </div>

      {/* Etiquetas en dos filas, cada una bajo el inicio de su tramo. */}
      <div className="relative h-24">
        {segments.map(
          (s) =>
            (s.labelWidth > 0 || hovered === s.block.id) && (
              <m.div
                key={s.block.id}
                className="absolute space-y-0.5"
                style={{
                  left: `${s.start}%`,
                  top: s.row === 0 ? 0 : 46,
                  maxWidth: s.labelWidth > 0 ? `${s.labelWidth}%` : undefined,
                }}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: dim(s.block.id), y: 0 }}
                transition={{ duration: 0.3, ease, delay: 0.5 }}
              >
                <p className="text-xs tabular-nums">
                  <span
                    className={`font-medium ${s.block.client_id === null ? 'text-warn' : 'text-ink'}`}
                  >
                    {formatHM(s.seconds)}
                  </span>
                  <span className="text-ink-3"> · {s.percent}%</span>
                </p>
                <p className="flex items-center gap-1.5 text-sm">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: colorOf(s.block) }}
                  />
                  <span
                    className={`truncate ${s.block.client_id === null ? 'text-warn' : 'text-ink'}`}
                  >
                    {nameOf(s.block)}
                  </span>
                </p>
              </m.div>
            ),
        )}

        {/* Fin de la barra: la jornada, como en el resto de la web en H:MM. */}
        <div className="absolute right-0 space-y-0.5 text-right" style={{ top: 46 }}>
          <p className="text-ink-3 text-xs tabular-nums">
            {formatHM(totalSeconds)} de {formatHM(workdaySeconds)}
          </p>
          <p className="flex items-center justify-end gap-1.5 text-sm">
            <span className="size-2 rounded-full border border-ink-2" />
            Jornada
          </p>
        </div>
      </div>
    </section>
  );
}
