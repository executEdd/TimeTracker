// Login (fuera del menú): correo y contraseña → POST /auth/login; el token queda en localStorage.
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client';
import { setSession } from '../auth/session';
import GlassBackdrop from '../components/GlassBackdrop';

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
    <div className="relative flex min-h-screen items-center justify-center p-6 text-[#171717]">
      <GlassBackdrop />
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-[20px] border border-white/70 bg-white/60 p-8 shadow-[0_8px_24px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl"
      >
        <h1 className="text-xl font-semibold">Iniciar sesión</h1>
        <label className="block space-y-1 text-sm">
          <span className="text-gray-600">Correo</span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 w-full rounded-[10px] border border-[#171717]/10 bg-white/80 px-3"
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
            className="h-10 w-full rounded-[10px] border border-[#171717]/10 bg-white/80 px-3"
          />
        </label>
        {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="h-10 w-full rounded-[10px] bg-[#171717] px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#262626] disabled:opacity-50"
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
