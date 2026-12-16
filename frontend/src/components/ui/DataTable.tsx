// Tabla sobre la superficie: encabezados tenues, filas separadas por una línea fina que se
// aclaran al pasar el cursor. El relleno de las celdas lo pone la tabla, así todas tienen el
// mismo ritmo. `bare` la deja sin borde, para meterla dentro de una Card.
import type { ReactNode } from 'react';
import { cx } from './cx';

const TABLE = [
  'w-full border-collapse text-sm',
  '[&_th]:h-10 [&_th]:px-4 [&_th]:font-medium [&_th]:text-ink-3 [&_th]:text-xs [&_th:not(.text-right)]:text-left',
  '[&_td]:px-4 [&_td]:py-2.5',
  '[&_thead_tr]:border-line [&_thead_tr]:border-b',
  '[&_tbody_tr]:border-line [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0',
  '[&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-raised/50',
].join(' ');

export default function DataTable({ bare, children }: { bare?: boolean; children: ReactNode }) {
  return (
    <div
      className={cx(
        'overflow-x-auto',
        !bare && 'surface-edge rounded-2xl border border-line bg-surface',
      )}
    >
      <table className={TABLE}>{children}</table>
    </div>
  );
}
