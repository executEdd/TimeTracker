// "Pregúntale a la IA" en Reportes (decisión 010): preguntas en lenguaje natural sobre las horas,
// actividades, reprocesos y rentabilidad. La IA consulta los mismos reportes con el rol de quien
// pregunta: un contador solo ve lo suyo y no tiene rentabilidad.
import { SendHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api } from '../../api/client';
import type { AiChatTurn } from '../../api/types';
import { getSession } from '../../auth/session';
import { messageOf } from '../../lib/errors';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { Input } from '../ui/controls';
import { cx } from '../ui/cx';
import IconButton from '../ui/IconButton';
import AiText from './AiText';

const EXAMPLES: Record<'team' | 'own', string[]> = {
  team: [
    '¿Qué cliente nos deja menos margen este mes?',
    '¿Quién tuvo más tiempo sin registrar la semana pasada?',
  ],
  own: ['¿Cuántas horas de nómina llevo este mes?', '¿En qué cliente trabajé más esta semana?'],
};

export default function AskPanel() {
  const [turns, setTurns] = useState<AiChatTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const examples = EXAMPLES[getSession()?.user.role === 'OPERATOR' ? 'own' : 'team'];

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || asking) return;
    setAsking(true);
    setError(null);
    setQuestion('');
    const history = turns;
    setTurns([...history, { role: 'user', content: q }]);
    const { data, error } = await api.POST('/ai/ask', { body: { question: q, history } });
    setAsking(false);
    if (error || !data) {
      setTurns(history);
      setQuestion(q);
      return setError(messageOf(error, 'La IA no pudo responder'));
    }
    setTurns([
      ...history,
      { role: 'user', content: q },
      { role: 'assistant', content: data.answer },
    ]);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(question);
  }

  return (
    <Card
      title="Pregúntale a la IA"
      actions={
        turns.length > 0 && (
          <IconButton
            icon={Trash2}
            label="Empezar otra conversación"
            onClick={() => {
              setTurns([]);
              setError(null);
            }}
          />
        )
      }
    >
      <div className="space-y-3 px-5 py-4">
        {turns.length === 0 ? (
          <div className="flex flex-wrap gap-2">
            {examples.map((example) => (
              <Button key={example} size="sm" variant="ghost" onClick={() => ask(example)}>
                {example}
              </Button>
            ))}
          </div>
        ) : (
          <ol className="space-y-3" aria-live="polite">
            {turns.map((turn, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: la conversación solo crece al final
                key={i}
                className={cx(
                  'max-w-[85%] rounded-xl px-3 py-2',
                  turn.role === 'user' ? 'ml-auto bg-raised text-sm' : 'border border-line',
                )}
              >
                {turn.role === 'user' ? turn.content : <AiText text={turn.content} />}
              </li>
            ))}
            {asking && (
              <li className="flex items-center gap-2 text-ink-3 text-sm">
                <Sparkles size={16} strokeWidth={1.75} className="animate-pulse text-accent" />
                Buscando en los reportes…
              </li>
            )}
          </ol>
        )}
        {error && <Alert>{error}</Alert>}
        <form onSubmit={submit} className="flex gap-2">
          <Input
            aria-label="Tu pregunta"
            placeholder="Pregunta sobre horas, clientes, reprocesos…"
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1"
          />
          <Button
            type="submit"
            icon={SendHorizontal}
            disabled={asking || question.trim().length < 2}
          >
            Preguntar
          </Button>
        </form>
        <p className="text-ink-3 text-xs">
          Responde con los bloques confirmados y lo que tu rol puede ver. Revisa las cifras
          importantes.
        </p>
      </div>
    </Card>
  );
}
