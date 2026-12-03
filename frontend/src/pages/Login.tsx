// Login (fuera del menú): correo y contraseña → POST /auth/login; el token queda en localStorage.
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client';
import { setSession } from '../auth/session';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const { data } = await api.POST('/auth/login', { body: { email, password } });
    setPending(false);
    if (!data) {
      setError('Correo o contraseña incorrectos');
      return;
    }
    setSession({ token: data.access_token, user: data.user });
    navigate('/', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded border bg-white p-6">
        <h1 className="text-xl font-semibold">Iniciar sesión</h1>
        <label className="block space-y-1 text-sm">
          <span className="text-gray-600">Correo</span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded border px-2 py-1.5"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-gray-600">Contraseña</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded border px-2 py-1.5"
          />
        </label>
        {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {pending ? 'Entrando…' : 'Entrar'}
        </button>
        {import.meta.env.VITE_MOCK === '1' && (
          <p className="text-xs text-gray-500">
            Simulación: admin@despacho.test, contador1@despacho.test o contador2@despacho.test,
            contraseña demo123.
          </p>
        )}
      </form>
    </div>
  );
}
