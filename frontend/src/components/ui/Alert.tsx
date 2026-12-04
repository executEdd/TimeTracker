// Mensaje de error de una acción o de una carga.
import { CircleAlert } from 'lucide-react';

export default function Alert({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative/10 px-3 py-2 text-negative text-sm"
    >
      <CircleAlert size={16} strokeWidth={1.75} className="shrink-0" />
      {children}
    </p>
  );
}
