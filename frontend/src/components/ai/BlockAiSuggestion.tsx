// Sugerencia de la IA para un bloque "Sin clasificar" (decisión 010): cliente y actividad con el
// porqué. Solo sugiere: "Aplicar" la guarda como un cambio normal del bloque.
import { Sparkles } from 'lucide-react';
import type { AiSuggestion, BlockPatch } from '../../api/types';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

const CONFIDENCE: Record<AiSuggestion['confidence'], string> = {
  alta: 'confianza alta',
  media: 'confianza media',
  baja: 'confianza baja',
};

export default function BlockAiSuggestion({
  suggestion,
  onApply,
  onClose,
}: {
  suggestion: AiSuggestion;
  onApply: (patch: BlockPatch) => void;
  onClose: () => void;
}) {
  const patch: BlockPatch = {
    ...(suggestion.client_id ? { client_id: suggestion.client_id } : {}),
    ...(suggestion.process_id ? { process_id: suggestion.process_id } : {}),
  };
  const found = [suggestion.client_name, suggestion.process_name].filter(Boolean).join(' · ');

  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 py-1 text-sm">
      <Sparkles size={16} strokeWidth={1.75} className="shrink-0 text-accent" />
      {found ? (
        <>
          <span>
            La IA sugiere <span className="font-medium">{found}</span>
          </span>
          <Badge>{CONFIDENCE[suggestion.confidence]}</Badge>
        </>
      ) : (
        <span>La IA no pudo saber el cliente ni la actividad.</span>
      )}
      <span className="basis-full text-ink-3 text-xs sm:basis-auto">{suggestion.reason}</span>
      <span className="ml-auto flex gap-2">
        {found && (
          <Button size="sm" variant="primary" onClick={() => onApply(patch)}>
            Aplicar
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onClose}>
          {found ? 'Descartar' : 'Cerrar'}
        </Button>
      </span>
    </div>
  );
}
