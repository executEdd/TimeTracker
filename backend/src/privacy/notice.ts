// Texto del aviso de privacidad simplificado (docs/aviso-privacidad.md), con los datos que cada
// despacho escribe en los Ajustes. Sin Nest ni Prisma, para probarlo como función pura.
import { createHash } from 'node:crypto';

/** `PrivacyNoticeSettings` en shared/api.openapi.yaml. */
export type FirmNotice = {
  firm_name: string;
  address: string;
  contact_email: string;
  full_notice_url: string;
};

export type Notice = { version: string; text: string; full_notice_url: string | null };

/** El aviso vigente, o null si al despacho le falta su nombre, su domicilio o su correo. */
export function buildNotice(firm: FirmNotice): Notice | null {
  if (!firm.firm_name || !firm.address || !firm.contact_email) return null;
  const url = firm.full_notice_url || null;
  const text = [
    `${firm.firm_name}, con domicilio en ${firm.address}, registra el programa, la ventana, el archivo y la página que usa en la computadora o sesión donde está instalado TimeTracker, solo dentro del horario de captura, y su inactividad.`,
    'Con eso y con su costo por hora mide el tiempo por cliente y proceso y calcula la rentabilidad.',
    'No toma capturas de pantalla, no registra teclas ni lee el contenido de sus archivos o mensajes.',
    'El bot de Telegram y la transcripción de notas de voz son voluntarios.',
    `Para limitar el uso de sus datos escriba a ${firm.contact_email}.`,
    url ? `Aviso integral: ${url}` : 'Pida el aviso integral en ese mismo correo.',
  ].join(' ');
  // La versión sale del texto: si cambia lo que el usuario leyó, tiene que aceptarlo otra vez.
  const version = createHash('sha256').update(text).digest('hex').slice(0, 8);
  return { version, text, full_notice_url: url };
}
