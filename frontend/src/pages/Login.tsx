// Login (fuera del menú): correo y contraseña → POST /auth/login; el token queda en localStorage.
// Dentro del agente inicia la sesión del agente, que es la misma de la bandeja.
// Conti acompaña lo que haces, siempre la misma figura que se transforma: saluda al llegar, mira el
// campo del correo y sigue lo que escribes; en la contraseña se voltea y cierra los ojos (si la
// muestras, se asoma con uno); piensa mientras entras y se alarma si los datos no son correctos.
// Si llegas desde la bienvenida, es la misma Conti, que vuela hasta aquí.
import { Eye, EyeOff } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { type FocusEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../api/client';
import { setSession } from '../auth/session';
import Aura, { type AuraState } from '../components/aura/Aura';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { Field, Input } from '../components/ui/controls';
import { cx } from '../components/ui/cx';
import { base, CONTI_LAYOUT, fast, flight, rise } from '../components/ui/motion';
import { desktopLogin, isDesktop } from '../desktop/bridge';
import { messageOf } from '../lib/errors';

type Focus = 'email' | 'password' | null;

const HELLO_MS = 2500;
const ALERT_MS = 1800;

/** Dónde va el cursor de texto del correo, de -1 (vacío) a 1: Conti lo sigue con la mirada. */
const caretAt = (text: string) => Math.max(-1, Math.min(1, text.length / 12 - 1));

export default function Login() {
  const navigate = useNavigate();
  const fromWelcome = (useLocation().state as { conti?: boolean } | null)?.conti === true;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focus, setFocus] = useState<Focus>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [greeting, setGreeting] = useState(true);
  const [alarmed, setAlarmed] = useState(false);
  const alarmTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setGreeting(false), HELLO_MS);
    return () => {
      clearTimeout(timer);
      clearTimeout(alarmTimer.current);
    };
  }, []);

  function alarm(message: string) {
    setPending(false);
    setError(message);
    setAlarmed(true);
    clearTimeout(alarmTimer.current);
    alarmTimer.current = setTimeout(() => setAlarmed(false), ALERT_MS);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    if (isDesktop()) {
      const failure = await desktopLogin(email, password);
      // Si entró, la página se vuelve a cargar: se queda en "Entrando…" hasta entonces.
      if (failure) alarm(failure);
      return;
    }
    const { data, error, response } = await api.POST('/auth/login', { body: { email, password } });
    if (!data) {
      const wrong = 'Correo o contraseña incorrectos';
      // 429: demasiados intentos; el backend dice cuánto esperar.
      alarm(response.status === 429 ? messageOf(error, wrong) : wrong);
      return;
    }
    setSession({ token: data.access_token, user: data.user });
    navigate('/', { replace: true });
  }

  // Qué campo tiene el foco. El botón del ojo cuenta como la contraseña; al pasar de un campo a
  // otro no se suelta, para que Conti no regrese a mirar al frente entre uno y otro.
  const focusOf = (target: EventTarget): Focus =>
    target === emailRef.current
      ? 'email'
      : target === passwordRef.current || target === toggleRef.current
        ? 'password'
        : null;
  const onBlur = (e: FocusEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(null);
  };

  // Lo que hace Conti. Mientras piensa o se alarma, no mira ningún campo.
  const busy = pending || alarmed;
  const watching = focus === 'email' && !busy;
  const hiding = focus === 'password' && !busy;
  const state: AuraState = pending
    ? 'think'
    : alarmed
      ? 'alert'
      : watching
        ? 'listen'
        : greeting && !focus
          ? 'hello'
          : 'idle';
  const caret = caretAt(email);
  const look: [number, number] | null = watching
    ? [caret, 0.9]
    : hiding
      ? showPassword
        ? [0.45, 0.75]
        : [-0.5, 0.15]
      : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6 text-ink">
      <m.form
        // Si Conti llega volando, la tarjeta solo aparece: moverla correría su lugar de llegada.
        {...(fromWelcome
          ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: base }
          : rise)}
        onSubmit={submit}
        onFocus={(e) => setFocus(focusOf(e.target))}
        onBlur={onBlur}
        className="surface-edge w-full max-w-sm rounded-3xl border border-line bg-surface p-8"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <m.div layoutId={CONTI_LAYOUT} transition={{ layout: flight }} className="grid">
            <Aura
              state={state}
              size={112}
              follow
              look={look}
              eyes={hiding ? (showPassword ? 'peek' : 'closed') : null}
              turn={hiding ? -10 : watching ? caret * 5 : 0}
              noAppear={fromWelcome}
            />
          </m.div>
          <h1 className="font-semibold text-2xl tracking-[-0.02em]">Iniciar sesión</h1>
          {/* Con la contraseña, la línea de abajo cambia: se cruzan en el mismo lugar. */}
          <p className="grid text-sm">
            <span
              aria-hidden={hiding}
              className={cx(
                'text-ink-3 transition duration-300 [grid-area:1/1]',
                hiding && '-translate-y-1 opacity-0',
              )}
            >
              TimeTracker del despacho
            </span>
            <span
              aria-hidden={!hiding}
              className={cx(
                'text-accent transition duration-300 [grid-area:1/1]',
                !hiding && 'translate-y-1 opacity-0',
              )}
            >
              Conti no mira tu contraseña
            </span>
          </p>
        </div>

        <div className="mt-8 space-y-4">
          <Field label="Correo">
            <Input
              ref={emailRef}
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10"
            />
          </Field>
          <Field label="Contraseña">
            <span className="relative block">
              <Input
                ref={passwordRef}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full pr-11"
              />
              <button
                ref={toggleRef}
                type="button"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                // El foco se queda en la contraseña: Conti sigue volteado mientras se asoma.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowPassword((shown) => !shown);
                  passwordRef.current?.focus();
                }}
                className="absolute top-1 right-1 grid size-8 place-items-center rounded-lg text-ink-3 transition hover:bg-raised-hover hover:text-ink active:scale-90"
              >
                <AnimatePresence initial={false} mode="popLayout">
                  <m.span
                    key={showPassword ? 'ocultar' : 'mostrar'}
                    className="grid"
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={fast}
                  >
                    {showPassword ? (
                      <EyeOff size={16} strokeWidth={1.75} />
                    ) : (
                      <Eye size={16} strokeWidth={1.75} />
                    )}
                  </m.span>
                </AnimatePresence>
              </button>
            </span>
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full">
            {pending ? 'Entrando…' : 'Entrar'}
          </Button>
        </div>

        <Link
          to="/bienvenida"
          state={{ conti: true }}
          className="mt-6 block text-center text-ink-3 text-xs transition-colors hover:text-ink"
        >
          Ver cómo funciona
        </Link>

        {import.meta.env.VITE_MOCK === '1' && (
          <p className="mt-6 text-center text-ink-3 text-xs">
            Simulación: admin@despacho.test, contador1@despacho.test o contador2@despacho.test,
            contraseña demo123
          </p>
        )}
      </m.form>
    </div>
  );
}
