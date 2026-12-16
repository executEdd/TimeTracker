// Bloque de contenido sobre la superficie, con título y acciones opcionales.
import type { ReactNode } from 'react';
import { cx } from './cx';

interface Props {
  title?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

export default function Card({ title, actions, className, children }: Props) {
  return (
    <section className={cx('surface-edge rounded-2xl border border-line bg-surface', className)}>
      {(title || actions) && (
        <header className="flex min-h-14 items-center justify-between gap-4 border-line border-b px-5">
          {title && <h2 className="font-semibold text-[15px] tracking-[-0.01em]">{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
