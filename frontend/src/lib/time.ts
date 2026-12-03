// Duraciones en formato H:MM, como las muestra y las captura la bandeja.

// 3900 → "1:05". Se redondea al minuto más cercano.
export function formatHM(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

// "1:05" → 3900. Devuelve null si el texto no es H:MM válido o es cero.
export function parseHM(text: string): number | null {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(text.trim());
  if (!match) return null;
  const seconds = (Number(match[1]) * 60 + Number(match[2])) * 60;
  return seconds > 0 ? seconds : null;
}

// La fecha de hoy en la zona del despacho, como YYYY-MM-DD.
export function todayInMexico(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}
