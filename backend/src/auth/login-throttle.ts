// Freno a los intentos de adivinar contraseñas. Los dos logins (web y agente) comparten la cuenta:
// 10 intentos cada 15 min por correo y dirección IP, y 100 por IP, para no bloquear a un despacho
// entero que sale a internet por la misma dirección. Se guarda en memoria: hay un solo backend.
import { createHash } from 'node:crypto';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';

const WINDOW_MS = 15 * 60_000;
const PER_ACCOUNT = 'account';

export const loginThrottle: ThrottlerModuleOptions = {
  throttlers: [
    { name: PER_ACCOUNT, limit: 10, ttl: WINDOW_MS },
    { name: 'ip', limit: 100, ttl: WINDOW_MS },
  ],
  errorMessage: 'Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.',
  setHeaders: false,
  // Sin la ruta en la clave: así cuentan juntos los dos logins. El guard va antes de validar el
  // cuerpo, por eso el correo puede traer cualquier cosa.
  generateKey: (context, ip, name) => {
    const body: unknown = context.switchToHttp().getRequest().body;
    const email = (body as { email?: unknown } | undefined)?.email;
    const account =
      name === PER_ACCOUNT && typeof email === 'string' ? email.trim().toLowerCase() : '';
    return createHash('sha256').update(`${name}|${ip}|${account}`).digest('hex');
  },
};
