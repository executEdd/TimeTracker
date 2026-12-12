// Borrado del detalle antiguo: se van los eventos y se quedan las horas. Requiere la base migrada y
// con el seed. Usa días de 2020 para no tocar los de las demás suites, que corren a la vez.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/common/prisma.service';
import { IngestService } from '../src/ingest/ingest.service';
import { RetentionService } from '../src/retention/retention.service';

const OLD = '2020-01-15';
const RECENT = '2020-01-20';
/** Las 0:00 del 20 de enero en México. */
const LIMIT = new Date('2020-01-20T06:00:00Z');

describe('borrado automático del detalle', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userId: string;
  const dates = [OLD, RECENT].map((d) => new Date(`${d}T00:00:00Z`));

  const cleanup = async () => {
    await prisma.event.deleteMany({ where: { startedAt: { lt: new Date('2020-02-01') } } });
    await prisma.block.deleteMany({ where: { userId, date: { in: dates } } });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    userId = (
      await prisma.user.findUniqueOrThrow({ where: { email: 'contador2@timetracker.test' } })
    ).id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  /** Media hora de Excel desde `hour` (UTC). */
  const work = (day: string, hour: string) =>
    app.get(IngestService).ingest(userId, [
      {
        event_id: randomUUID(),
        kind: 'window',
        started_at: `${day}T${hour}:00:00Z`,
        ended_at: `${day}T${hour}:30:00Z`,
        window: { process_name: 'EXCEL.EXE', window_title: 'Prenomina_BS.xlsx - Excel' },
      },
    ]);

  const seconds = async (day: string) =>
    (
      await prisma.block.findMany({
        where: { userId, date: new Date(`${day}T00:00:00Z`) },
        orderBy: { measuredSeconds: 'desc' },
      })
    ).map((b) => b.measuredSeconds);

  it('borra los eventos viejos, deja los recientes y conserva las horas de los bloques', async () => {
    await work(OLD, '15');
    await work(OLD, '16');
    await work(RECENT, '15');
    expect(await seconds(OLD)).toEqual([3600]);

    expect(await app.get(RetentionService).purge(LIMIT)).toBe(2);

    expect(await prisma.event.count({ where: { userId, startedAt: { lt: LIMIT } } })).toBe(0);
    expect(await seconds(OLD)).toEqual([3600]);
    expect(await seconds(RECENT)).toEqual([1800]);
  });

  it('un evento atrasado de un día ya borrado se suma aparte, sin perder lo anterior', async () => {
    // Llega de una laptop que pasó meses sin conexión.
    await work(OLD, '18');
    expect(await seconds(OLD)).toEqual([3600, 1800]);

    // Y los días con detalle se siguen recalculando como siempre.
    await work(RECENT, '16');
    expect(await seconds(RECENT)).toEqual([3600]);
  });
});
