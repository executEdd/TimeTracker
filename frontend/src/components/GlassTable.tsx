// Tabla sobre un panel de vidrio, con el lenguaje del menú lateral: filas separadas por un filo fino
// que se iluminan al pasar el cursor, encabezados discretos y casillas en el azul de la selección.
// El relleno de las celdas lo pone la tabla, para que todas tengan el mismo ritmo.
import type { ReactNode } from 'react';
import { GLASS } from './glass';

const TABLE = [
  'w-full border-collapse text-sm',
  '[&_th]:px-3 [&_th]:py-3 [&_th]:text-xs [&_th]:font-medium [&_th]:text-[#737373]',
  '[&_td]:px-3 [&_td]:py-2.5',
  '[&_thead_tr]:border-b [&_thead_tr]:border-[#171717]/8 [&_thead_tr]:text-left',
  '[&_tbody_tr]:border-b [&_tbody_tr]:border-[#171717]/6 [&_tbody_tr:last-child]:border-b-0',
  '[&_tbody_tr]:transition-colors [&_tbody_tr]:duration-150 [&_tbody_tr:hover]:bg-white/60',
  '[&_input]:accent-[#1d64c9]',
].join(' ');

export default function GlassTable({ children }: { children: ReactNode }) {
  return (
    <div className={`overflow-x-auto rounded-[16px] bg-white/55 ${GLASS}`}>
      <table className={TABLE}>{children}</table>
    </div>
  );
}
