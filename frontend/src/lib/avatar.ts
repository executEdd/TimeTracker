// Foto de perfil: se recorta en el navegador (AvatarCropper) y se sube ya pequeña.
import { api } from '../api/client';
import { type Crop, sourceOf } from './crop';
import { messageOf } from './errors';
import { createStore } from './store';

const SIZE = 192;
const store = createStore<string | null>(null);
export const useAvatar = store.use;

/** La de quien entró; mientras llega, no se ve la del anterior. */
export function loadAvatar() {
  store.set(null);
  api
    .GET('/me/avatar')
    .then(({ data }) => store.set(data?.image ?? null))
    .catch(() => {});
}

/** Lee la foto elegida, ya girada como se tomó. Falla si no es una imagen. */
export const readPhoto = (file: File) => createImageBitmap(file);

/** Sube la foto ya recortada y devuelve el error, si hay. */
export async function uploadAvatar(image: string): Promise<string | null> {
  const { data, error } = await api.PUT('/me/avatar', { body: { image } });
  if (!data) return messageOf(error, 'No se pudo guardar la foto');
  store.set(data.image);
  return null;
}

export async function removeAvatar(): Promise<string | null> {
  const { data } = await api.DELETE('/me/avatar');
  if (!data) return 'No se pudo quitar la foto';
  store.set(null);
  return null;
}

export function drawCrop(canvas: HTMLCanvasElement, photo: ImageBitmap, crop: Crop) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { x, y, side } = sourceOf(crop, photo);
  context.imageSmoothingQuality = 'high';
  // Una foto con transparencia no debe conservar el dibujo anterior.
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(photo, x, y, side, side, 0, 0, canvas.width, canvas.height);
}

export function cropToDataUrl(photo: ImageBitmap, crop: Crop): string {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  drawCrop(canvas, photo, crop);
  return canvas.toDataURL('image/webp', 0.85);
}
