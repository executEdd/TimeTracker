// Botón de solo ícono (editar, eliminar, cerrar…). El nombre va en `label`: tooltip y lector de
// pantalla.
import type { LucideIcon } from 'lucide-react';
import { m } from 'motion/react';
import { cx } from './cx';
import { fast } from './motion';

interface Props {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}

export default function IconButton({
  icon: Icon,
  label,
  onClick,
  danger,
  disabled,
  className,
}: Props) {
  return (
    <m.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      transition={fast}
      className={cx(
        'inline-grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-raised disabled:opacity-40',
        danger ? 'hover:text-negative' : 'hover:text-ink',
        className,
      )}
    >
      <Icon size={16} strokeWidth={1.75} />
    </m.button>
  );
}
