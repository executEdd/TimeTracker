// Cifrado de la llave de IA del despacho antes de guardarla. La clave sale de JWT_SECRET: si se
// cambia, las llaves guardadas dejan de leerse y hay que ponerlas otra vez.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const derive = (secret: string) =>
  Buffer.from(hkdfSync('sha256', secret, '', 'timetracker:ai-key', 32));

/** El dueño va como dato autenticado: un valor copiado a la fila de otro no se descifra. */
export function encryptKey(key: string, secret: string, owner: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derive(secret), iv).setAAD(Buffer.from(owner));
  const text = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString('base64');
}

/** La llave, o null si no se puede descifrar. */
export function decryptKey(stored: string, secret: string, owner: string): string | null {
  try {
    const bytes = Buffer.from(stored, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', derive(secret), bytes.subarray(0, 12), {
      authTagLength: 16,
    })
      .setAAD(Buffer.from(owner))
      .setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
