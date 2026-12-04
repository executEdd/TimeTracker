// Normalización compartida por las reglas: sin acentos, en mayúsculas y partido en palabras.

// Palabras de unión que los nombres de archivo suelen omitir: "Papel_Trabajo_Impuestos.xlsx" (el
// ejemplo de la spec) debe coincidir con la palabra clave "papel de trabajo".
const STOPWORDS = new Set(['DE', 'DEL', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'EN', 'AL', 'PARA', 'POR']);

/**
 * "Prenómina_de_BS.xlsx" → ["PRENOMINA", "BS", "XLSX"]. Separa por todo lo que no sea letra o
 * número y quita las palabras de unión.
 */
export function words(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !STOPWORDS.has(word));
}

/** Si `phrase` aparece en `haystack` como palabras completas y seguidas. */
export function hasPhrase(haystack: string[], phrase: string): boolean {
  const needle = words(phrase);
  if (needle.length === 0) return false;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((w, j) => haystack[i + j] === w)) return true;
  }
  return false;
}

/**
 * El elemento con el puntaje más alto. Si dos elementos distintos empatan arriba, devuelve `null`:
 * las reglas no adivinan entre dos clientes.
 */
export function uniqueBest<T>(scored: { item: T; score: number }[]): T | null {
  let best: { item: T; score: number } | null = null;
  let tie = false;
  for (const candidate of scored) {
    if (!best || candidate.score > best.score) {
      best = candidate;
      tie = false;
    } else if (candidate.score === best.score && candidate.item !== best.item) {
      tie = true;
    }
  }
  return best && !tie ? best.item : null;
}

/** Ruta comparable: diagonales normales, sin la final, en minúsculas. */
export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}
