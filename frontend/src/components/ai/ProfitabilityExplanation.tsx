// "Explicar con IA" en Rentabilidad (decisión 010, solo ADMIN y SUPERUSER): por qué un cliente
// (o el periodo) deja ganancia o pérdida y qué revisar. A la IA solo le llegan números sumados.
import { Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { ReportRange } from '../../api/types';
import { messageOf } from '../../lib/errors';
import Alert from '../ui/Alert';
import Card from '../ui/Card';
import IconButton from '../ui/IconButton';
import AiText from './AiText';

/** Qué se pide explicar: un cliente o, sin `clientId`, el periodo completo. */
export type ExplainTarget = { clientId?: string; label: string };

export default function ProfitabilityExplanation({
  range,
  target,
  onClose,
}: {
  range: ReportRange;
  target: ExplainTarget;
  onClose: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { from, to } = range;
  const { clientId } = target;

  useEffect(() => {
    let live = true;
    setText(null);
    setError(null);
    api
      .POST('/ai/profitability/explanation', {
        body: { from, to, ...(clientId ? { client_id: clientId } : {}) },
      })
      .then(({ data, error }) => {
        if (!live) return;
        if (error || !data) setError(messageOf(error, 'La IA no pudo explicar la rentabilidad'));
        else setText(data.explanation);
      });
    return () => {
      live = false;
    };
  }, [from, to, clientId]);

  return (
    <Card
      title={`Explicación de la IA · ${target.label}`}
      actions={<IconButton icon={X} label="Cerrar la explicación" onClick={onClose} />}
    >
      <div className="px-5 py-4" aria-live="polite">
        {error ? (
          <Alert>{error}</Alert>
        ) : text === null ? (
          <p className="flex items-center gap-2 text-ink-3 text-sm">
            <Sparkles size={16} strokeWidth={1.75} className="animate-pulse text-accent" />
            La IA está revisando los números…
          </p>
        ) : (
          <AiText text={text} />
        )}
        <p className="mt-3 text-ink-3 text-xs">
          Generado por IA a partir de las cifras de este reporte. Revísalo antes de decidir.
        </p>
      </div>
    </Card>
  );
}
