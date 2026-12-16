// Etiqueta neutra. El punto de color solo cuando el color significa algo (el de una actividad,
// vigente…); `mono` para códigos como RFC, carpetas o ejecutables.
import type { ReactNode } from 'react';
import { cx } from './cx';

interface Props {
  dot?: string;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}

export default function Badge({ dot, mono, className, children }: Props) {
  return (
    <span
      className={cx(
        'inline-flex h-6 max-w-full items-center gap-1.5 rounded-full bg-raised px-2.5 text-xs text-ink-2',
        mono && 'font-mono',
        className,
      )}
    >
      {dot && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
