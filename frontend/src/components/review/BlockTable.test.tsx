import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mockBlocks, mockClients, mockProcesses } from '../../api/mock';
import type { Block } from '../../api/provisional';
import BlockTable from './BlockTable';

const render = (blocks: Block[]) =>
  renderToString(
    <BlockTable
      blocks={blocks}
      clients={mockClients}
      processes={mockProcesses}
      selected={new Set()}
      onToggle={() => {}}
      onToggleAll={() => {}}
      onPatch={() => {}}
    />,
  );

const rowOf = (html: string, index: number) => html.split('<tr')[index + 2];

describe('tabla de bloques', () => {
  const blocks = mockBlocks('2026-12-03');
  const html = render(blocks);

  it('muestra una fila por bloque con el tiempo en H:MM', () => {
    expect(html.split('<tr').slice(2)).toHaveLength(blocks.length);
    expect(html.match(/aria-label="Seleccionar bloque"/g)).toHaveLength(
      blocks.filter((b) => b.status === 'PENDING').length,
    );
    expect(html).toContain('1:05');
  });

  it('un bloque sin cliente dice "Sin clasificar" y se marca', () => {
    const row = rowOf(
      html,
      blocks.findIndex((b) => b.client_id === null),
    );
    expect(row).toContain('Sin clasificar');
    expect(row).toContain('data-unclassified="true"');
  });

  it('un bloque confirmado lleva candado y no se edita', () => {
    const row = rowOf(
      html,
      blocks.findIndex((b) => b.status === 'CONFIRMED'),
    );
    expect(row).toContain('data-locked="true"');
    expect(row).toContain('aria-label="Confirmado"');
    expect(row).toContain('disabled=""');
  });

  it('un tiempo ajustado muestra el medido tachado y el origen Ajustado', () => {
    const row = rowOf(
      html,
      blocks.findIndex((b) => b.origin === 'ADJUSTED'),
    );
    expect(row).toContain('line-through');
    expect(row).toContain('Ajustado');
  });

  it('un reproceso muestra quién lo causó', () => {
    const row = rowOf(
      html,
      blocks.findIndex((b) => b.is_rework),
    );
    expect(row).toContain('¿Quién lo causó?');
    expect(row).toMatch(/<option value="CLIENT" selected="">Cliente<\/option>/);
  });
});
