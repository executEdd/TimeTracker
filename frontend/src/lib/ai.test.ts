import { describe, expect, it } from 'vitest';
import { paragraphsOf } from './ai';

describe('respuestas de la IA', () => {
  it('separa párrafos y viñetas y quita las negritas de markdown', () => {
    expect(
      paragraphsOf('Planeta deja pérdida.\n\n- **Tarifa** baja: $260\n• Reprocesos: 3'),
    ).toEqual([
      { bullet: false, text: 'Planeta deja pérdida.' },
      { bullet: true, text: 'Tarifa baja: $260' },
      { bullet: true, text: 'Reprocesos: 3' },
    ]);
  });
});
