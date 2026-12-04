// "Ver mi día" en la bandeja abre {web}/acceso#code=…: un código de un solo uso que vence en
// 60 s. Va en el fragmento de la dirección, que el navegador no manda al servidor.
export function codeFromHash(hash: string): string | null {
  const code = new URLSearchParams(hash.replace(/^#/, '')).get('code');
  return code?.trim() || null;
}
