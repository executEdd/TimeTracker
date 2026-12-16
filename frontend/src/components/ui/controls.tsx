// Campos de formulario con el mismo alto, fondo y borde: texto, número, fecha, selector y área. El
// estilo base (`.control` en index.css) se ajusta con clases de utilidad: `h-8`, `w-20`…
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';

export const CONTROL = 'control';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx(CONTROL, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cx(CONTROL, 'control-select', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx(CONTROL, 'h-auto py-2', className)} {...props} />;
}

/** Casilla; con `switch`, interruptor: para lo que se aplica en cuanto se cambia. */
export function Checkbox({
  className,
  switch: isSwitch,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { switch?: boolean }) {
  return (
    <input
      type="checkbox"
      role={isSwitch ? 'switch' : undefined}
      className={cx(!isSwitch && 'size-4', className)}
      {...props}
    />
  );
}

/** Etiqueta arriba, el campo y, si hace falta, una ayuda abajo. */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: el campo llega en `children`.
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-xs text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-3">{hint}</span>}
    </label>
  );
}
