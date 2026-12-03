import { describe, expect, it } from 'vitest';
import {
  confirmMockBlocks,
  createManualMockBlock,
  discardMockBlock,
  type MockBlock,
  type MockResult,
  mergeMockBlocks,
  patchMockBlock,
  splitMockBlock,
} from './mock';

// Cada prueba usa otro día, para no compartir bloques en memoria.
const id = (date: string, n: number) => `b-${date}-${n}`;
const dataOf = <T>(result: MockResult<T>) => {
  if (!('data' in result)) throw new Error(result.message);
  return result.data;
};
const seconds = (b: MockBlock) => b.adjusted_seconds ?? b.measured_seconds;

describe('acciones de la bandeja (simulación)', () => {
  it('unir suma los tiempos y las herramientas en un solo bloque', () => {
    const d = '2026-11-01';
    const merged = dataOf(mergeMockBlocks([id(d, 1), id(d, 2)]));
    expect(merged.measured_seconds).toBe(3900 + 1200);
    expect(merged.tools).toEqual(['EXCEL.EXE', 'NOI.exe', 'chrome.exe']);
  });

  it('unir con un tiempo ajustado conserva el ajuste en la suma', () => {
    const d = '2026-11-02';
    const merged = dataOf(mergeMockBlocks([id(d, 1), id(d, 5)]));
    expect(seconds(merged)).toBe(3900 + 2400);
    expect(merged.origin).toBe('ADJUSTED');
  });

  it('unir pide 2 bloques o más y no acepta confirmados', () => {
    const d = '2026-11-03';
    expect(mergeMockBlocks([id(d, 1)])).toMatchObject({ status: 400 });
    expect(mergeMockBlocks([id(d, 1), id(d, 7)])).toMatchObject({ status: 409 });
  });

  it('dividir conserva el total del bloque', () => {
    const d = '2026-11-04';
    const [rest, part] = dataOf(
      splitMockBlock(id(d, 1), { seconds: 900, client_id: 'c-planeta', process_id: 'p-diot' }),
    );
    expect(seconds(rest) + seconds(part)).toBe(3900);
    expect(part).toMatchObject({
      client_name: 'Planeta',
      process_name: 'INFORMATIVA FEDERAL DIOT',
    });
  });

  it('la parte nueva debe durar menos que el bloque', () => {
    const d = '2026-11-05';
    const input = { seconds: 3900, client_id: 'c-bs', process_id: 'p-nominas' };
    expect(splitMockBlock(id(d, 1), input)).toMatchObject({ status: 400 });
  });

  it('no se confirma un "Sin clasificar"; ya asignado, sí', () => {
    const d = '2026-11-06';
    expect(confirmMockBlocks({ ids: [id(d, 4)] })).toMatchObject({ status: 400 });

    patchMockBlock(id(d, 4), { client_id: 'c-bs' });
    expect(dataOf(confirmMockBlocks({ ids: [id(d, 4)] }))[0].status).toBe('CONFIRMED');
  });

  it('confirmar todo el día confirma todos los pendientes', () => {
    const d = '2026-11-07';
    patchMockBlock(id(d, 4), { client_id: 'c-bs' });
    patchMockBlock(id(d, 8), { client_id: 'c-planeta' });
    expect(dataOf(confirmMockBlocks({ date: d }))).toHaveLength(9);
  });

  it('descartar deja el bloque como descartado y ya no se edita', () => {
    const d = '2026-11-08';
    expect(dataOf(discardMockBlock(id(d, 2))).status).toBe('DISCARDED');
    expect(patchMockBlock(id(d, 2), { client_id: 'c-bs' })).toMatchObject({ status: 409 });
  });

  it('una actividad manual entra como bloque Manual del día', () => {
    const block = dataOf(
      createManualMockBlock({
        client_id: 'c-luis',
        process_id: 'p-atencion',
        date: '2026-11-09',
        seconds: 3 * 3600,
        notes: 'Visita a Pachuca',
      }),
    );
    expect(block).toMatchObject({
      id: 'b-2026-11-09-11',
      origin: 'MANUAL',
      client_name: 'Luis Fernández',
      notes: 'Visita a Pachuca',
    });
  });
});
