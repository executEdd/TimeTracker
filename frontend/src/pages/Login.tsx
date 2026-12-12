// Login (fuera del menú): correo y contraseña → POST /auth/login; el token queda en localStorage.
// Dentro del agente inicia la sesión del agente, que es la misma de la bandeja.
// Aura saluda al entrar, escucha mientras se escribe y se alarma si los datos no son correctos.
import { m } from 'motion/react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api/client';
import { setSession } from '../auth/session';
import Aura, { type AuraCristalElement } from '../components/aura/Aura';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { Field, Input } from '../components/ui/controls';
import { rise } from '../components/ui/motion';
import { desktopLogin, isDesktop } from '../desktop/bridge';
import { messageOf } from '../lib/errors';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [typing, setTyping] = useState(false);
  const aura = useRef<AuraCristalElement>(null);

  useEffect(() => {
    aura.current?.play('hello', 2500);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    if (isDesktop()) {
      const failure = await desktopLogin(email, password);
      // Si entró, la página se vuelve a cargar: se queda en "Entrando…" hasta entonces.
      if (!failure) return;
      setPending(false);
      setError(failure);
      aura.current?.play('alert', 1800);
      return;
    }
    const { data, error, response } = await api.POST('/auth/login', { body: { email, password } });
    setPending(false);
    if (!data) {
      const wrong = 'Correo o contraseña incorrectos';
      // 429: demasiados intentos; el backend dice cuánto esperar.
      setError(response.status === 429 ? messageOf(error, wrong) : wrong);
      aura.current?.play('alert', 1800);
      return;
    }
    setSession({ token: data.access_token, user: data.user });
    navigate('/', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6 text-ink">
      <m.form
        {...rise}
        onSubmit={submit}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        className="w-full max-w-sm rounded-2xl border border-line bg-surface p-8"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <Aura
            ref={aura}
            state={pending ? 'think' : typing ? 'listen' : 'idle'}
            size={112}
            follow
          />
          <h1 className="font-medium text-xl">Iniciar sesión</h1>
          <p className="text-ink-3 text-sm">TimeTracker del despacho</p>
        </div>

        <div className="mt-8 space-y-4">
          <Field label="Correo">
            <Input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10"
            />
          </Field>
          <Field label="Contraseña">
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10"
            />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" variant="primary" disabled={pending} className="h-10 w-full">
            {pending ? 'Entrando…' : 'Entrar'}
          </Button>
        </div>

        <Link
          to="/bienvenida"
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
