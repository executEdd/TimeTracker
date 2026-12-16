// Un recuadro de las páginas tipo bento: de qué es, el control y una línea de ayuda.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import Card from './Card';
import { cx } from './cx';

interface Props {
  icon: LucideIcon;
  title: string;
  hint: string;
  warn?: boolean;
  className?: string;
  children: ReactNode;
}

export default function Tile({ icon: Icon, title, hint, warn, className, children }: Props) {
  return (
    <Card className={cx('flex flex-col gap-3 p-4', className)}>
      <h2 className="flex items-center gap-2 font-semibold text-sm tracking-[-0.005em]">
        <Icon size={16} strokeWidth={1.75} className="text-accent" />
        {title}
      </h2>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
      <p className={cx('text-xs', warn ? 'text-warn' : 'text-ink-3')}>{hint}</p>
    </Card>
  );
}
