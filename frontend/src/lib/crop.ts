// Cuentas del recorte de la foto de perfil. `x` y `y` son cuánto se movió la foto desde el centro, en
// partes del recuadro (0.5 = medio recuadro), así no dependen del tamaño con que se dibuja.
export interface Crop {
  zoom: number;
  x: number;
  y: number;
}
type Size = { width: number; height: number };

export const MAX_ZOOM = 4;
export const CENTERED: Crop = { zoom: 1, x: 0, y: 0 };

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** Deja la foto siempre cubriendo el recuadro: sin huecos en las orillas. */
export function keepInside({ zoom, x, y }: Crop, { width, height }: Size): Crop {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const short = Math.min(width, height);
  return {
    zoom: z,
    x: clamp(x, ((width / short) * z - 1) / 2),
    y: clamp(y, ((height / short) * z - 1) / 2),
  };
}

/** Acerca o aleja sin mover lo que está en el centro del recuadro. */
export const zoomTo = (crop: Crop, zoom: number, size: Size): Crop => {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const ratio = z / crop.zoom;
  return keepInside({ zoom: z, x: crop.x * ratio, y: crop.y * ratio }, size);
};

/** El cuadro de la foto original que queda dentro. */
export function sourceOf({ zoom, x, y }: Crop, { width, height }: Size) {
  const side = Math.min(width, height) / zoom;
  return { x: width / 2 - x * side - side / 2, y: height / 2 - y * side - side / 2, side };
}
