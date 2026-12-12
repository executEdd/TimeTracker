import { decryptKey, encryptKey } from './key-cipher';

describe('cifrado de la llave de IA', () => {
  const key = 'sk-ant-api03-ejemplo-de-prueba';
  const stored = encryptKey(key, 'secreto', 'u1');

  it('solo se lee con el mismo secreto y para el mismo dueño', () => {
    expect(stored).not.toContain(key);
    expect(decryptKey(stored, 'secreto', 'u1')).toBe(key);
    expect(decryptKey(stored, 'otro', 'u1')).toBeNull();
    expect(decryptKey(stored, 'secreto', 'u2')).toBeNull();
    expect(decryptKey('basura', 'secreto', 'u1')).toBeNull();
  });

  it('la misma llave no se guarda dos veces igual', () => {
    expect(encryptKey(key, 'secreto', 'u1')).not.toBe(stored);
  });
});
