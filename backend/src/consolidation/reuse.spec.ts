import { matchBlocks } from './reuse';

const block = (id: string, clientId: string | null, processId: string | null) => ({
  id,
  clientId,
  processId,
});
const group = (clientId: string | null, processId: string | null) => ({ clientId, processId });

describe('reutilizar bloques al consolidar', () => {
  it('cada grupo conserva el id del bloque de su mismo cliente y proceso', () => {
    const { matched, stale } = matchBlocks(
      [block('b1', 'A', 'nomina'), block('b2', 'B', 'facturacion')],
      [group('B', 'facturacion'), group('A', 'nomina')],
    );
    expect(matched.map((m) => m.blockId)).toEqual(['b2', 'b1']);
    expect(stale).toEqual([]);
  });

  it('"Sin clasificar" (sin cliente ni proceso) también conserva su id', () => {
    const { matched } = matchBlocks([block('b1', null, null)], [group(null, null)]);
    expect(matched[0].blockId).toBe('b1');
  });

  it('un grupo nuevo pide bloque nuevo y un bloque sin grupo se borra', () => {
    const { matched, stale } = matchBlocks(
      [block('b1', 'A', 'nomina'), block('b2', 'A', 'impuestos')],
      [group('A', 'nomina'), group('B', 'nomina')],
    );
    expect(matched.map((m) => m.blockId)).toEqual(['b1', null]);
    expect(stale).toEqual(['b2']);
  });

  it('con dos bloques de la misma clave, se reutiliza uno y el otro se borra', () => {
    const { matched, stale } = matchBlocks(
      [block('b1', 'A', 'nomina'), block('b2', 'A', 'nomina')],
      [group('A', 'nomina')],
    );
    expect(matched[0].blockId).toBe('b1');
    expect(stale).toEqual(['b2']);
  });

  it('el mismo proceso con y sin cliente son claves distintas', () => {
    const { matched, stale } = matchBlocks([block('b1', null, 'nomina')], [group('A', 'nomina')]);
    expect(matched[0].blockId).toBeNull();
    expect(stale).toEqual(['b1']);
  });
});
