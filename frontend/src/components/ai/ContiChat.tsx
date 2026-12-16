// Conti, el asistente de la web (decisión 010): un botón flotante con la cara del personaje abajo a
// la derecha, en todas las secciones, que abre un chat para preguntar sobre los reportes (horas,
// clientes, actividades, reprocesos y, solo para administración, rentabilidad). La IA
// consulta los mismos reportes con el rol de quien pregunta.
//
// La cara acompaña la conversación: escucha mientras escribes, piensa mientras busca, habla al
// responder y se alegra si la respuesta llegó bien. La conversación dura lo que la pestaña
// (sessionStorage), es de cada usuario y se borra al cerrar sesión; se puede empezar de nuevo.
import { RotateCcw, SendHorizontal, X } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { api } from '../../api/client';
import type { AiChatTurn } from '../../api/types';
import {
  CONTI_CHAT_PREFIX,
  canSeeProfitability,
  getSession,
  type SessionUser,
} from '../../auth/session';
import { messageOf } from '../../lib/errors';
import Aura, { type AuraState } from '../aura/Aura';
import { cx } from '../ui/cx';
import IconButton from '../ui/IconButton';
import { base, fast } from '../ui/motion';
import AiText from './AiText';

const TEASER_KEY = 'conti.teaser';

const EXAMPLES: Record<'admin' | 'team' | 'own', string[]> = {
  admin: [
    '¿Qué cliente nos deja menos margen este mes?',
    '¿Quién trabajó más horas esta semana?',
    '¿Cuántos reprocesos causó cada cliente este mes?',
  ],
  team: [
    '¿Qué cliente se llevó más horas este mes?',
    '¿Quién trabajó más horas esta semana?',
    '¿Cuántos reprocesos causó cada cliente este mes?',
  ],
  own: [
    '¿Cuántas horas de nómina llevo este mes?',
    '¿En qué cliente trabajé más esta semana?',
    '¿Cuánto tiempo me faltó registrar la semana pasada?',
  ],
};

/** Las preguntas de ejemplo según lo que ve cada rol: la del margen, solo administración. */
export function examplesFor(user: SessionUser | undefined): string[] {
  if (canSeeProfitability(user)) return EXAMPLES.admin;
  return EXAMPLES[user?.role === 'OPERATOR' ? 'own' : 'team'];
}

type Turn = AiChatTurn & { failed?: boolean };

function readTurns(key: string): Turn[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '[]') as Turn[];
  } catch {
    return [];
  }
}

const firstName = (name?: string) => name?.split(' ')[0] ?? '';

export default function ContiChat() {
  const session = getSession();
  const examples = examplesFor(session?.user);
  const storageKey = `${CONTI_CHAT_PREFIX}${session?.user.id ?? 'anonimo'}`;
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>(() => readTurns(storageKey));
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [face, setFace] = useState<AuraState>('idle');
  const [teaser, setTeaser] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(turns));
  }, [storageKey, turns]);

  // Una sola vez por pestaña, Conti se presenta con un globo junto al botón.
  useEffect(() => {
    if (sessionStorage.getItem(TEASER_KEY)) return;
    const show = setTimeout(() => setTeaser(true), 1500);
    const hide = setTimeout(() => setTeaser(false), 9000);
    sessionStorage.setItem(TEASER_KEY, '1');
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  // Al abrir: el cursor en la pregunta. Con cada mensaje nuevo, baja hasta el final.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: baja al final cuando cambia la conversación
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns, asking, open]);

  // Esc cierra el chat.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || asking) return;
    setAsking(true);
    setError(null);
    setQuestion('');
    setFace('think');
    // Solo los turnos que sí tuvieron respuesta van como historia.
    const history = turns.filter((t) => !t.failed).map(({ role, content }) => ({ role, content }));
    setTurns((current) => [...current, { role: 'user', content: q }]);
    const { data, error } = await api.POST('/ai/ask', { body: { question: q, history } });
    setAsking(false);
    if (error || !data) {
      setTurns((current) =>
        current.map((t, i) => (i === current.length - 1 ? { ...t, failed: true } : t)),
      );
      setError(messageOf(error, 'Conti no pudo responder. Inténtalo de nuevo.'));
      setFace('alert');
      setTimeout(() => setFace('idle'), 2500);
      return;
    }
    setTurns((current) => [...current, { role: 'assistant', content: data.answer }]);
    setFace('talk');
    setTimeout(() => setFace('happy'), 1600);
    setTimeout(() => setFace('idle'), 3200);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(question);
  }

  // Enter envía; Shift+Enter hace un salto de línea.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask(question);
    }
  }

  function restart() {
    setTurns([]);
    setError(null);
    setFace('hello');
    setTimeout(() => setFace('idle'), 2000);
    inputRef.current?.focus();
  }

  function toggle() {
    setTeaser(false);
    if (!open) {
      setFace('hello');
      setTimeout(() => setFace('idle'), 2000);
    }
    setOpen(!open);
  }

  return (
    <div className="fixed right-6 bottom-6 z-30 flex flex-col items-end gap-3">
      <AnimatePresence>
        {open && (
          <m.section
            role="dialog"
            aria-label="Chat con Conti"
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.92, transition: fast }}
            transition={base}
            style={{ transformOrigin: '100% 100%' }}
            className="material-thick flex h-[min(620px,calc(100vh-8rem))] w-[400px] flex-col overflow-hidden rounded-3xl border border-line-strong"
          >
            <header className="flex items-center gap-3 border-line border-b px-4 py-3">
              <Aura state={face} size={48} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold tracking-[-0.01em]">Conti</p>
                <p className="truncate text-ink-3 text-xs">
                  {asking ? 'Buscando en tus reportes…' : 'Tu asistente de reportes · IA'}
                </p>
              </div>
              {turns.length > 0 && (
                <IconButton icon={RotateCcw} label="Empezar otra conversación" onClick={restart} />
              )}
              <IconButton icon={X} label="Cerrar el chat" onClick={() => setOpen(false)} />
            </header>

            <ol
              ref={listRef}
              className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
              aria-live="polite"
            >
              <Bubble from="assistant">
                ¡Hola{session ? `, ${firstName(session.user.name)}` : ''}! Soy Conti. Pregúntame por
                horas, clientes, actividades o reprocesos
                {session?.user.role === 'OPERATOR' ? ' de tu trabajo' : ' del despacho'}.
              </Bubble>
              {turns.length === 0 && (
                <li className="flex flex-wrap gap-2 pt-1">
                  {examples.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => ask(example)}
                      className="rounded-full border border-accent/30 bg-accent/5 px-3 py-1.5 text-left text-accent text-xs transition hover:bg-accent/15 active:scale-[0.97]"
                    >
                      {example}
                    </button>
                  ))}
                </li>
              )}
              {turns.map((turn, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: la conversación solo crece al final
                <Bubble key={i} from={turn.role} failed={turn.failed}>
                  {turn.role === 'user' ? turn.content : <AiText text={turn.content} />}
                </Bubble>
              ))}
              {asking && (
                <Bubble from="assistant">
                  <span className="flex gap-1 py-1" role="img" aria-label="Conti está escribiendo">
                    {[0, 1, 2].map((i) => (
                      <m.span
                        key={i}
                        className="size-1.5 rounded-full bg-ink-3"
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{
                          duration: 1,
                          repeat: Number.POSITIVE_INFINITY,
                          delay: i * 0.2,
                        }}
                      />
                    ))}
                  </span>
                </Bubble>
              )}
              {error && (
                <li role="alert" className="text-center text-negative text-xs">
                  {error}
                </li>
              )}
            </ol>

            <form onSubmit={submit} className="border-line border-t p-3">
              <div className="control flex h-auto items-end gap-2 rounded-2xl py-2 pr-2">
                <textarea
                  ref={inputRef}
                  aria-label="Tu pregunta para Conti"
                  rows={1}
                  maxLength={500}
                  value={question}
                  placeholder="Escribe tu pregunta…"
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={onKeyDown}
                  onFocus={() => !asking && setFace('listen')}
                  onBlur={() => !asking && setFace('idle')}
                  className="max-h-28 min-h-6 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-ink-3 [field-sizing:content] focus-visible:outline-none"
                />
                <m.button
                  type="submit"
                  aria-label="Enviar"
                  title="Enviar (Enter)"
                  disabled={asking || question.trim().length < 2}
                  whileTap={{ scale: 0.9 }}
                  transition={fast}
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-page transition-opacity disabled:opacity-30"
                >
                  <SendHorizontal size={16} strokeWidth={2} />
                </m.button>
              </div>
              <p className="mt-2 text-center text-[11px] text-ink-3">
                Conti usa IA y solo ve lo que tu rol puede ver. Revisa las cifras importantes.
              </p>
            </form>
          </m.section>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-3">
        <AnimatePresence>
          {teaser && !open && (
            <m.button
              type="button"
              onClick={toggle}
              initial={{ opacity: 0, x: 8, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 8, scale: 0.96 }}
              transition={base}
              style={{ transformOrigin: '100% 50%' }}
              className="relative rounded-2xl bg-ink px-4 py-2.5 font-medium text-page text-sm shadow-lg shadow-black/30"
            >
              ¿Te ayudo con tus reportes?
              <span
                aria-hidden
                className="absolute top-1/2 -right-1 size-3 -translate-y-1/2 rotate-45 rounded-[2px] bg-ink"
              />
            </m.button>
          )}
        </AnimatePresence>
        <m.button
          type="button"
          onClick={toggle}
          aria-label={open ? 'Cerrar el chat con Conti' : 'Pregúntale a Conti'}
          aria-expanded={open}
          title={open ? 'Cerrar' : 'Pregúntale a Conti'}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          transition={fast}
          className={cx(
            'grid size-16 place-items-center rounded-full bg-surface transition-colors',
            open ? 'border border-line-strong' : 'ai-glow',
          )}
        >
          {open ? (
            <X size={22} strokeWidth={1.75} className="text-ink-2" />
          ) : (
            <Aura state={asking ? 'think' : 'idle'} size={52} follow />
          )}
        </m.button>
      </div>
    </div>
  );
}

function Bubble({
  from,
  failed,
  children,
}: {
  from: 'user' | 'assistant';
  failed?: boolean;
  children: ReactNode;
}) {
  return (
    <m.li
      initial={{ opacity: 0, y: 6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={base}
      style={{ transformOrigin: from === 'user' ? '100% 100%' : '0% 100%' }}
      className={cx('flex', from === 'user' ? 'justify-end' : 'justify-start')}
    >
      <div
        className={cx(
          'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed',
          from === 'user'
            ? 'rounded-br-md bg-accent/15 text-ink'
            : 'rounded-bl-md border border-line bg-raised/70',
          failed && 'opacity-60',
        )}
      >
        {children}
      </div>
    </m.li>
  );
}
