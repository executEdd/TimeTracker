// Línea de la jornada por hora: los tramos de cada bloque en el reloj del día (hora del despacho),
// de la primera a la última hora con registro. Los huecos son tiempo sin registro. Al pasar el
// mouse por un tramo se resaltan todos los del mismo bloque y abajo se ve su horario. Los bloques
// sin eventos (manuales o partes de una división) no tienen hora: se listan aparte.
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Block, TimelineSpan } from '../../api/types';
import { colorOf, effectiveSeconds, nameOf } from '../../lib/blocks';
import { formatHM } from '../../lib/time';
import { ease } from '../ui/motion';

/** Minutos desde la medianoche en la zona del despacho. */
export function minutesOf(iso: string): number {
  const [h, min] = new Date(iso)
    .toLocaleTimeString('en-GB', {
      timeZone: 'America/Mexico_City',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    .split(':')
    .map(Number);
  return h * 60 + min;
}

/** 545 → "9:05". */
export const clockOf = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

export interface HourSegment {
  block: Block;
  from: number;
  to: number;
  /** Inicio y ancho, en % de la barra. */
  start: number;
  width: number;
}

/** Tramos en la barra, las horas del eje y los bloques que no tienen hora. */
export function layoutHours(spans: TimelineSpan[], blocks: Block[]) {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const known = spans.flatMap((span) => {
    const block = byId.get(span.block_id);
    if (!block) return [];
    const from = minutesOf(span.started_at);
    // Un tramo que pasa de la medianoche se corta ahí.
    const to = Math.max(from, minutesOf(span.ended_at) < from ? 24 * 60 : minutesOf(span.ended_at));
    return [{ block, from, to }];
  });
  const withHours = new Set(known.map((s) => s.block.id));
  const withoutHours = blocks.filter((b) => !withHours.has(b.id) && effectiveSeconds(b) > 0);
  if (known.length === 0) return { segments: [], ticks: [], withoutHours, first: 0, last: 0 };

  const first = Math.min(...known.map((s) => s.from));
  const last = Math.max(...known.map((s) => s.to));
  const axisFrom = Math.floor(first / 60) * 60;
  // Una marca por hora; si el día es muy largo, cada dos. El eje termina en una marca.
  const hours = Math.max(Math.ceil(last / 60) * 60, axisFrom + 60) - axisFrom;
  const step = hours > 12 * 60 ? 120 : 60;
  const range = Math.ceil(hours / step) * step;
  const axisTo = axisFrom + range;
  const at = (minutes: number) => ((minutes - axisFrom) / range) * 100;

  const segments: HourSegment[] = known.map((s) => ({
    ...s,
    start: at(s.from),
    width: at(s.to) - at(s.from),
  }));
  const ticks: { label: string; at: number }[] = [];
  for (let t = axisFrom; t <= axisTo; t += step) ticks.push({ label: clockOf(t), at: at(t) });
  return { segments, ticks, withoutHours, first, last };
}

export default function HourTimeline({
  date,
  userId,
  blocks,
}: {
  date: string;
  userId?: string;
  blocks: Block[];
}) {
  const [spans, setSpans] = useState<TimelineSpan[] | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  // Se vuelve a pedir cada vez que cambian los bloques (la recarga de cada minuto, una unión, una
  // división…), para que los tramos sigan a la tabla.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `blocks` es el aviso para volver a pedir.
  useEffect(() => {
    let live = true;
    api
      .GET('/blocks/timeline', { params: { query: { date, user_id: userId } } })
      .then(({ data }) => {
        if (live && data) setSpans(data);
      });
    return () => {
      live = false;
    };
  }, [date, userId, blocks]);

  const { segments, ticks, withoutHours, first, last } = layoutHours(spans ?? [], blocks);
  const dim = (id: string) => (hovered && hovered !== id ? 0.35 : 1);
  const hoveredBlock = blocks.find((b) => b.id === hovered);
  const hoveredSpans = segments.filter((s) => s.block.id === hovered);

  return (
    <div className="space-y-3">
      <div className="relative h-9 overflow-hidden rounded-full bg-raised">
        {segments.length > 0 && (
          <m.div
            className="absolute inset-0"
            initial={{ clipPath: 'inset(0 100% 0 0)' }}
            animate={{ clipPath: 'inset(0 0% 0 0)' }}
            transition={{ duration: 0.9, ease }}
          >
            {segments.map((s) => (
              <m.div
                key={`${s.block.id}-${s.from}`}
                title={`${clockOf(s.from)}–${clockOf(s.to)} · ${nameOf(s.block)}`}
                onMouseEnter={() => setHovered(s.block.id)}
                onMouseLeave={() => setHovered(null)}
                className="absolute inset-y-0 border-page border-r bg-linear-to-b from-white/15 to-transparent transition-opacity"
                style={{
                  backgroundColor: colorOf(s.block),
                  opacity: dim(s.block.id),
                  minWidth: 2,
                }}
                initial={false}
                animate={{ left: `${s.start}%`, width: `${s.width}%` }}
                transition={{ duration: 0.5, ease }}
              />
            ))}
          </m.div>
        )}
        {spans !== null && segments.length === 0 && (
          <span className="absolute inset-0 grid place-items-center text-ink-3 text-xs">
            Ningún bloque de este día tiene hora: solo hay actividades manuales
          </span>
        )}
      </div>

      <div className="relative h-24">
        {/* Fila de arriba: el reloj. */}
        {spans === null ? (
          <p className="text-ink-3 text-xs">Cargando el horario…</p>
        ) : (
          ticks.map((t, i) => (
            <span
              key={t.label}
              className="absolute top-0 flex flex-col items-center gap-1 text-ink-3 text-xs tabular-nums"
              style={{
                left: `${t.at}%`,
                transform:
                  i === 0
                    ? undefined
                    : i === ticks.length - 1
                      ? 'translateX(-100%)'
                      : 'translateX(-50%)',
                alignItems: i === 0 ? 'flex-start' : i === ticks.length - 1 ? 'flex-end' : 'center',
              }}
            >
              <span className="h-1.5 w-px bg-line-strong" />
              {t.label}
            </span>
          ))
        )}

        {/* Fila de abajo: el bloque bajo el mouse, o lo que no tiene hora. */}
        <div className="absolute right-40 left-0 space-y-0.5" style={{ top: 46 }}>
          {hoveredBlock ? (
            <>
              <p className="truncate text-ink-3 text-xs tabular-nums">
                {hoveredSpans.map((s) => `${clockOf(s.from)}–${clockOf(s.to)}`).join(' · ')}
                {' · '}
                <span className="text-ink">{formatHM(effectiveSeconds(hoveredBlock))}</span>
              </p>
              <p className="flex items-center gap-1.5 text-sm">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: colorOf(hoveredBlock) }}
                />
                <span
                  className={`truncate ${hoveredBlock.client_id === null ? 'text-warn' : 'text-ink'}`}
                >
                  {nameOf(hoveredBlock)}
                </span>
              </p>
            </>
          ) : withoutHours.length > 0 ? (
            <>
              <p className="text-ink-3 text-xs">Sin hora (manuales o divididos)</p>
              <p className="truncate text-ink-2 text-sm">
                {withoutHours
                  .map((b) => `${nameOf(b)} ${formatHM(effectiveSeconds(b))}`)
                  .join(' · ')}
              </p>
            </>
          ) : (
            segments.length > 0 && (
              <p className="pt-4 text-ink-3 text-xs">
                Pasa el mouse por un tramo para ver su cliente, actividad y horario
              </p>
            )
          )}
        </div>

        {/* Fin: de cuándo a cuándo hubo registro. */}
        {segments.length > 0 && (
          <div className="absolute right-0 space-y-0.5 text-right" style={{ top: 46 }}>
            <p className="text-ink-3 text-xs tabular-nums">
              {clockOf(first)} – {clockOf(last)}
            </p>
            <p className="flex items-center justify-end gap-1.5 text-sm">
              <span className="size-2 rounded-full border border-ink-2" />
              Registro del día
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
