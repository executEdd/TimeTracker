// Inicio de sesión del agente (D2.4): correo y contraseña del despacho. El token lo guarda
// Rust cifrado, así que esto solo se ve la primera vez o después de "Cerrar sesión".
import { isTauri } from '@tauri-apps/api/core';
import { m } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { commands, type SessionUser } from '../bindings';

// En el navegador (sin Tauri) el login se simula para revisar el diseño.
async function previewLogin(email: string): Promise<SessionUser> {
  await new Promise((done) => setTimeout(done, 900));
  return { name: 'Contador 1', email };
}

const field =
  'h-9 w-full rounded-lg border border-white/8 bg-raised px-3 text-ink placeholder:text-ink-3 focus:outline-2 focus:outline-accent disabled:opacity-60';

export default function LoginForm({
  onBusy,
  onSignedIn,
}: {
  onBusy: (busy: boolean) => void;
  onSignedIn: (user: SessionUser) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      const user = isTauri() ? await commands.login(email, password) : await previewLogin(email);
      onSignedIn(user);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'No se pudo iniciar sesión');
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="mb-1 text-center text-ink-2 text-xs">Inicia sesión para enviar tu tiempo</p>
      <input
        type="email"
        required
        autoComplete="username"
        placeholder="Correo"
        aria-label="Correo"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={busy}
        className={field}
      />
      <input
        type="password"
        required
        autoComplete="current-password"
        placeholder="Contraseña"
        aria-label="Contraseña"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={busy}
        className={field}
      />
      <p role="alert" className="min-h-4 text-center text-red-300/90 text-xs leading-snug">
        {error}
      </p>
      <m.button
        type="submit"
        disabled={busy}
        whileTap={{ scale: 0.97 }}
        className="h-9 rounded-lg bg-accent font-medium text-surface transition-opacity focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-60"
      >
        {busy ? 'Entrando…' : 'Entrar'}
      </m.button>
    </form>
  );
}
