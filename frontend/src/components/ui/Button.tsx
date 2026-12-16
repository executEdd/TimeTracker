// Botón de la web, en forma de cápsula. Primario en marfil con texto oscuro (como "Reanudar" del
// agente); secundario sobre la superficie elevada; fantasma solo texto; peligro con el texto en rojo
// tenue; IA (Conti) en dorado con el halo `ai-glow`. Se hunde en cuanto se presiona, no al soltar.
import type { LucideIcon } from 'lucide-react';
import { type HTMLMotionProps, m } from 'motion/react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { fast } from './motion';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink font-medium text-page hover:bg-white',
  secondary: 'surface-edge border border-line bg-raised text-ink hover:bg-raised-hover',
  ghost: 'text-ink-2 hover:bg-raised hover:text-ink',
  danger: 'surface-edge border border-line bg-raised text-negative hover:bg-raised-hover',
  ai: 'ai-glow bg-accent/10 font-medium text-accent hover:bg-accent/20',
};

const SIZES = {
  sm: 'h-8 px-3.5',
  md: 'h-9 px-4',
  lg: 'h-10 px-5',
};

interface Props extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: keyof typeof SIZES;
  icon?: LucideIcon;
  children: ReactNode;
}

export default function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  type = 'button',
  className,
  children,
  ...props
}: Props) {
  return (
    <m.button
      type={type}
      whileTap={props.disabled ? undefined : { scale: 0.96 }}
      transition={fast}
      className={cx(
        'inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-full text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        SIZES[size],
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {Icon && <Icon size={16} strokeWidth={1.75} className="shrink-0" />}
      {children}
    </m.button>
  );
}
