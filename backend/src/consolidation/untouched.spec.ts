// Qué bloques se rehacen al llegar eventos nuevos. El flujo completo (PATCH de reproceso y nota,
// y otro lote del agente) se prueba en test/consolidation.e2e-spec.ts.
import { untouchedAutoBlocks } from './untouched';

describe('untouchedAutoBlocks', () => {
  const date = new Date('2026-09-10T00:00:00Z');

  it('rehace solo automáticos pendientes sin reproceso ni nota y con su detalle', () => {
    expect(untouchedAutoBlocks('u1', date)).toEqual({
      userId: 'u1',
      date,
      origin: 'AUTO',
      status: 'PENDING',
      isRework: false,
      notes: null,
      detailPurgedAt: null,
    });
  });
});
