// Acción de una fila como burbuja con ícono, igual que las del menú lateral.
import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
}

export default function BubbleButton({ icon: Icon, label, onClick, danger }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`inline-grid size-8 place-items-center rounded-full border border-[#171717]/8 bg-white/90 text-[#525252] shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors duration-150 ${
        danger ? 'hover:text-[#dc2626]' : 'hover:text-[#171717]'
      }`}
    >
      <Icon size={16} strokeWidth={1.5} />
    </button>
  );
}
