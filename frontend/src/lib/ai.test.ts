import { describe, expect, it, vi } from 'vitest';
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

describe('chat de Conti al cerrar sesión', () => {
  it('borra las conversaciones guardadas y conserva lo demás', async () => {
    // Como sessionStorage: cada dato es una llave propia y los métodos no se enumeran.
    const storage: Record<string, string> = {
      'conti.chat.u-admin': '[{"role":"assistant","content":"Margen de Renacido…"}]',
      'conti.teaser': '1',
    };
    Object.defineProperty(storage, 'removeItem', {
      value: (key: string) => delete storage[key],
      enumerable: false,
    });
    vi.stubGlobal('localStorage', { removeItem: () => {} });
    vi.stubGlobal('sessionStorage', storage);
    const { clearSession } = await import('../auth/session');
    clearSession();
    expect(Object.keys(storage)).toEqual(['conti.teaser']);
    vi.unstubAllGlobals();
  });
});
