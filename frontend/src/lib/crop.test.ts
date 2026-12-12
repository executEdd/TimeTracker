import { describe, expect, it } from 'vitest';
import { CENTERED, keepInside, MAX_ZOOM, sourceOf, zoomTo } from './crop';

const wide = { width: 400, height: 200 };

describe('recorte de la foto de perfil', () => {
  it('empieza centrado y con el lado corto completo', () => {
    expect(sourceOf(CENTERED, wide)).toEqual({ x: 100, y: 0, side: 200 });
  });

  it('no deja huecos por más que se mueva', () => {
    const right = keepInside({ zoom: 1, x: 9, y: 9 }, wide);
    expect(sourceOf(right, wide)).toEqual({ x: 0, y: 0, side: 200 });
    const left = keepInside({ zoom: 1, x: -9, y: -9 }, wide);
    expect(sourceOf(left, wide)).toEqual({ x: 200, y: 0, side: 200 });
  });

  it('al acercar conserva lo que está en el centro', () => {
    const moved = keepInside({ zoom: 1, x: 0.25, y: 0 }, wide);
    const center = (crop: typeof moved) => {
      const { x, side } = sourceOf(crop, wide);
      return x + side / 2;
    };
    expect(center(zoomTo(moved, 2, wide))).toBeCloseTo(center(moved));
  });

  it('al alejar vuelve a cubrir el recuadro, y el acercamiento tiene tope', () => {
    const corner = keepInside({ zoom: 4, x: 9, y: 9 }, wide);
    expect(sourceOf(zoomTo(corner, 1, wide), wide)).toEqual({ x: 0, y: 0, side: 200 });
    expect(zoomTo(CENTERED, 99, wide).zoom).toBe(MAX_ZOOM);
  });
});
