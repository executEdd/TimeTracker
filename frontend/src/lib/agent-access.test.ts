import { describe, expect, it } from 'vitest';
import { codeFromHash } from './agent-access';

describe('código de "Ver mi día"', () => {
  it('lo toma del fragmento de la dirección', () => {
    expect(codeFromHash('#code=abc-_123')).toBe('abc-_123');
  });

  it.each(['', '#', '#code=', '#otro=1'])('sin código en "%s"', (hash) => {
    expect(codeFromHash(hash)).toBeNull();
  });
});
