// Antes de mandar un texto a la IA se tapan los datos personales que pueden venir en un título de
// ventana o en una nota: CURP, RFC y correos (decisión 010). La CURP va primero porque sus
// primeros 10 caracteres también parecen un RFC.
const CURP = /\b[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z\d]\d\b/gi;
const RFC = /\b[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}\b/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export function redact(text: string): string {
  return text.replace(CURP, '[CURP]').replace(RFC, '[RFC]').replace(EMAIL, '[correo]');
}
