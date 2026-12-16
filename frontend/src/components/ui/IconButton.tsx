// Botón redondo de solo ícono (editar, eliminar, cerrar…). El nombre va en `label`: tooltip y
// lector de pantalla. Con `ai`, dorado con el halo de los botones de IA (Conti).
import type { LucideIcon } from 'lucide-react';
import { m } from 'motion/react';
import { cx } from './cx';
import { fast } from './motion';

interface Props {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
  ai?: boolean;
  disabled?: boolean;
  className?: string;
}

export default function IconButton({
  icon: Icon,
  label,
  onClick,
  danger,
  ai,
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
      whileTap={disabled ? undefined : { scale: 0.9 }}
      transition={fast}
      className={cx(
        'inline-grid size-8 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40',
        ai
          ? 'ai-glow bg-accent/10 text-accent hover:bg-accent/20'
          : cx('text-ink-3 hover:bg-raised', danger ? 'hover:text-negative' : 'hover:text-ink'),
        className,
      )}
    >
      <Icon size={16} strokeWidth={1.75} />
    </m.button>
  );
}
