// El mensaje del backend si lo trae; si no, uno genérico.
export const messageOf = (error: unknown, fallback = 'No se pudo guardar el cambio') =>
  (error as { message?: string } | undefined)?.message ?? fallback;
