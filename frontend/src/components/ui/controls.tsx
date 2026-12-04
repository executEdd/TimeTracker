// Campos de formulario con el mismo alto, fondo y borde: texto, número, fecha, selector y área.
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';

export const CONTROL =
  'h-9 rounded-lg border border-line bg-raised px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-line-strong focus:border-accent/60 disabled:cursor-not-allowed disabled:opacity-50';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx(CONTROL, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cx(CONTROL, 'pr-8', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx(CONTROL, 'h-auto py-2', className)} {...props} />;
}

export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      className={cx('size-4 cursor-pointer disabled:cursor-not-allowed', className)}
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
