// Normalización compartida por las reglas: sin acentos, en mayúsculas y partido en palabras.

/** "Prenómina_BS.xlsx" → ["PRENOMINA", "BS", "XLSX"]. Separa por todo lo que no sea letra o número. */
export function words(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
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

/** Ruta comparable: diagonales normales, sin la final, en minúsculas. */
export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}
