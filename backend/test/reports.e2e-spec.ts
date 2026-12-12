// Reportes (B8). Requiere la base migrada y con el seed. Usa bloques confirmados de una semana
// propia y comprueba el caso de demo: Renacido (tarifa 150) sale con pérdida. La rentabilidad
// solo la ven ADMIN y SUPERUSER; el seed no tiene supervisor, así que la prueba crea uno.
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const BS = '00000000-0000-4000-8000-000000000001';
const RENACIDO = '00000000-0000-4000-8000-000000000003';
const FROM = '2026-07-06'; // lunes
const TO = '2026-07-10';
const SUPERVISOR = 'e2e-supervisor';

type Summary = { current: Record<string, unknown>; alerts: { kind: string }[] };

describe('reportes (B8)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  const token: Record<string, string> = {};
  const userId: Record<string, string> = {};
  const range = { date: { gte: new Date(`${FROM}T00:00:00Z`), lte: new Date(`${TO}T00:00:00Z`) } };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: `${SUPERVISOR}@timetracker.test` } });
    await prisma.user.create({
      data: {
        name: 'E2E Supervisora',
        email: `${SUPERVISOR}@timetracker.test`,
        passwordHash: await hash('demo123', 4),
        role: 'SUPERVISOR',
      },
    });
    for (const who of ['contador1', 'contador2', 'admin', SUPERVISOR]) {
      const res = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: `${who}@timetracker.test`, password: 'demo123' }),
      });
      const body = (await res.json()) as { access_token: string; user: { id: string } };
      token[who] = body.access_token;
      userId[who] = body.user.id;
    }
    const nomina = (await prisma.process.findUniqueOrThrow({ where: { code: 3 } })).id;
    await prisma.block.deleteMany({ where: range });
    const confirmed = {
      status: 'CONFIRMED' as const,
      processId: nomina,
      date: new Date(`${FROM}T00:00:00Z`),
    };
    await prisma.block.createMany({
      data: [
        // contador1 (costo 250): 2 h de BS (600) y 4 h de Renacido (150), una de ellas reproceso.
        { ...confirmed, userId: userId.contador1, clientId: BS, measuredSeconds: 7200 },
        { ...confirmed, userId: userId.contador1, clientId: RENACIDO, measuredSeconds: 10800 },
        {
          ...confirmed,
          userId: userId.contador1,
          clientId: RENACIDO,
          measuredSeconds: 4000,
          adjustedSeconds: 3600,
          isRework: true,
          reworkCause: 'FIRM',
        },
        // contador2 (costo 200): 1 h de BS. Un bloque pendiente no cuenta en rentabilidad.
        { ...confirmed, userId: userId.contador2, clientId: BS, measuredSeconds: 3600 },
        {
          ...confirmed,
          status: 'PENDING',
          userId: userId.contador2,
          clientId: BS,
          measuredSeconds: 9999,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.block.deleteMany({ where: range });
    await prisma.user.deleteMany({ where: { email: `${SUPERVISOR}@timetracker.test` } });
    await app.close();
  });

  const get = async (who: string, path: string) => {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${base}${path}${sep}from=${FROM}&to=${TO}`, {
      headers: { authorization: `Bearer ${token[who]}` },
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown>[] };
  };

  it('rentabilidad: Renacido sale con pérdida y va primero', async () => {
    const { body } = await get('admin', '/reports/profitability');
    expect(body).toEqual([
      {
        client_id: RENACIDO,
        client_name: 'Renacido',
        seconds: 14400,
        cost: 1000,
        revenue: 600,
        margin: -400,
        margin_pct: -66.67,
      },
      {
        client_id: BS,
        client_name: 'BS Ecológico',
        seconds: 10800,
        cost: 700,
        revenue: 1800,
        margin: 1100,
        margin_pct: 61.11,
      },
    ]);
  });

  it('un contador no ve la rentabilidad y en horas solo ve lo suyo', async () => {
    expect((await get('contador2', '/reports/profitability')).status).toBe(403);
    const { body } = await get('contador2', '/reports/hours?group_by=user');
    expect(body).toEqual([{ id: userId.contador2, name: 'Contador 2', seconds: 3600 }]);
  });

  it('supervisión ve las horas de todos, pero no la rentabilidad ni el dinero del resumen', async () => {
    expect((await get(SUPERVISOR, '/reports/profitability')).status).toBe(403);
    const { body } = await get(SUPERVISOR, '/reports/hours?group_by=user');
    expect(body).toEqual([
      { id: userId.contador1, name: 'Contador 1', seconds: 21600 },
      { id: userId.contador2, name: 'Contador 2', seconds: 3600 },
    ]);
    const summary = (await get(SUPERVISOR, '/reports/summary')).body as unknown as Summary;
    expect(summary.current).toMatchObject({
      seconds: 25200,
      revenue: null,
      cost: null,
      margin: null,
    });
    expect(summary.alerts.filter((a) => a.kind === 'loss' || a.kind === 'turned_loss')).toEqual([]);
  });

  it('administración sí ve el dinero del resumen', async () => {
    const summary = (await get('admin', '/reports/summary')).body as unknown as Summary;
    expect(summary.current).toMatchObject({
      seconds: 25200,
      revenue: 2400,
      cost: 1700,
      margin: 700,
    });
  });

  it('reprocesos y sin registrar', async () => {
    expect((await get('admin', '/reports/rework')).body).toEqual([
      { client_id: RENACIDO, client_name: 'Renacido', client_caused: 0, firm_caused: 1 },
    ]);
    const rows = (await get('contador2', '/reports/unregistered')).body;
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({
      date: FROM,
      registered_seconds: 13599,
      workday_seconds: 28800,
    });
  });

  it('fechas inválidas: 400', async () => {
    const res = await fetch(`${base}/reports/hours?group_by=client&from=2026-07-10&to=2026-07-01`, {
      headers: { authorization: `Bearer ${token.admin}` },
    });
    expect(res.status).toBe(400);
  });
});
