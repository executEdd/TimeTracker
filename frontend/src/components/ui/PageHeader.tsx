// Encabezado de una sección: título (y una línea de contexto) a la izquierda, controles a la derecha.
import type { ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  children?: ReactNode;
}

export default function PageHeader({ title, description, children }: Props) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="font-semibold text-[28px] leading-8 tracking-[-0.022em]">{title}</h1>
        {description && <p className="text-ink-3 text-sm">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
