import { describe, expect, it } from 'vitest';
import { mockBlocks } from '../api/mock';
import { unclassifiedWarning } from './blocks';

describe('aviso al confirmar bloques sin cliente', () => {
  const blocks = mockBlocks('2026-12-03');
  const unclassified = blocks.filter((b) => b.client_id === null);
  const classified = blocks.filter((b) => b.client_id !== null);

  it('sin bloques "Sin clasificar" no hay aviso', () => {
    expect(unclassifiedWarning(classified)).toBeNull();
  });

  it('cuenta los bloques sin cliente y avisa que no llegan a los reportes', () => {
    expect(unclassifiedWarning(unclassified.slice(0, 1))).toMatch(
      /^1 bloque sigue .* lo confirmas/,
    );
    expect(unclassifiedWarning(blocks)).toMatch(
      new RegExp(`^${unclassified.length} bloques siguen .*reportes por cliente`),
    );
  });
});
