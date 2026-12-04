// Nota del bloque (qué se hizo), bajo su trazabilidad. Con IA (decisión 010), "Escribir con IA"
// propone el texto a partir de los programas y títulos del bloque; el contador lo revisa y lo
// guarda. Un bloque confirmado, o el día de otro usuario, solo muestra su nota.
import { Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { api } from '../../api/client';
import type { Block, BlockPatch } from '../../api/types';
import { messageOf } from '../../lib/errors';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import { Textarea } from '../ui/controls';

export default function BlockNote({
  block,
  locked,
  aiEnabled,
  onPatch,
}: {
  block: Block;
  /** Confirmado o de solo lectura: no se edita. */
  locked: boolean;
  aiEnabled: boolean;
  onPatch: (id: string, patch: BlockPatch) => void;
}) {
  const saved = block.notes ?? '';
  const [draft, setDraft] = useState(saved);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();

  if (locked) {
    return saved ? <p className="text-ink-2 text-sm">Nota: {saved}</p> : null;
  }

  async function writeWithAi() {
    setWriting(true);
    setError(null);
    const { data, error } = await api.POST('/ai/blocks/{id}/description', {
      params: { path: { id: block.id } },
    });
    setWriting(false);
    if (error || !data) return setError(messageOf(error, 'Conti no pudo escribir la nota'));
    setDraft(data.description);
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <label htmlFor={noteId} className="block text-ink-3 text-xs">
          Nota del bloque (qué se hizo)
        </label>
        <Textarea
          id={noteId}
          value={draft}
          maxLength={500}
          rows={2}
          placeholder="Por ejemplo: revisión de la prenómina y cálculo de la nómina en NOI"
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {aiEnabled && (
          <Button
            size="sm"
            variant="ghost"
            icon={Sparkles}
            disabled={writing}
            onClick={writeWithAi}
          >
            {writing ? 'Escribiendo…' : 'Escribir con Conti'}
          </Button>
        )}
        <Button
          size="sm"
          disabled={writing || draft.trim() === saved.trim()}
          onClick={() => onPatch(block.id, { notes: draft.trim() || null })}
        >
          Guardar nota
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
