// Aviso de Conti en la revisión diaria (decisión 010): cuando hay bloques "Sin clasificar"
// pendientes, ofrece sugerir el cliente y la actividad de todos a la vez. Cada sugerencia aparece
// bajo su bloque con "Aplicar"; nada cambia hasta que el contador la acepta.
import { Sparkles } from 'lucide-react';
import { m } from 'motion/react';
import Aura from '../aura/Aura';
import Button from '../ui/Button';
import { rise } from '../ui/motion';

export default function ContiReviewTip({
  count,
  onSuggestAll,
}: {
  count: number;
  onSuggestAll: () => void;
}) {
  const blocks = count === 1 ? '1 bloque sin clasificar' : `${count} bloques sin clasificar`;
  return (
    <m.div
      {...rise}
      role="status"
      className="flex flex-wrap items-center gap-4 rounded-2xl border border-accent/25 bg-accent/5 py-2 pr-4 pl-2"
    >
      <Aura state="talk" size={48} />
      <p className="min-w-60 flex-1 text-sm">
        <span className="font-medium">Tienes {blocks}.</span>{' '}
        <span className="text-ink-2">
          Puedo sugerirte el cliente y la actividad de cada uno con lo que se ve en sus títulos.
        </span>
      </p>
      <Button size="sm" variant="primary" icon={Sparkles} onClick={onSuggestAll}>
        Sugerir con Conti
      </Button>
    </m.div>
  );
}
