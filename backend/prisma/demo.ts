// Historia de demo: los últimos días hábiles antes de hoy, con bloques ya confirmados para que los
// reportes (rentabilidad, actividad top, horas, no registrado, reprocesos) muestren algo real.
// Requiere el seed (clientes, actividades, usuarios, tarifas y costos). No toca el día de hoy.
//
//   pnpm --filter backend demo              carga (o recarga) la historia
//   pnpm --filter backend demo --simular    muestra lo que cargaría, sin escribir nada
//   pnpm --filter backend demo --borrar     borra solo los bloques de demo
//
// Cada bloque tiene un id calculado de (usuario, día, posición): recargar no duplica y --borrar
// quita exactamente esos bloques, sin marcas visibles en la web.
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { localToday } from '../src/common/local-day';
import type { BlockOrigin, ReworkCause } from '../src/generated/prisma/client';
import { PrismaClient } from '../src/generated/prisma/client';

const DAYS = 10; // días hábiles de historia
const ERASE_WINDOW = 90; // días hacia atrás que revisa --borrar (por si se cargó otro día)
const MAX_BLOCKS_PER_DAY = 10;

// Clientes del seed (ids fijos).
const BS = '00000000-0000-4000-8000-000000000001';
const PLANETA = '00000000-0000-4000-8000-000000000002';
const RENACIDO = '00000000-0000-4000-8000-000000000003'; // tarifa 150 < costo: sale con pérdida
const LUIS = '00000000-0000-4000-8000-000000000004';
const VERONICA = '00000000-0000-4000-8000-000000000005';

type Plan = {
  client: string;
  code: number; // actividad del catálogo del despacho
  minutes: number;
  tools: string[];
  rework?: ReworkCause;
  adjust?: { minutes: number; reason: string };
};

/** El día de cada contador. `weekday` 1 = lunes … 5 = viernes; `i` varía un poco los tiempos. */
const days: Record<string, (weekday: number, i: number) => Plan[]> = {
  'contador1@timetracker.test': (weekday, i) => [
    {
      client: BS,
      code: 3, // NOMINA
      minutes: 95 + (i % 3) * 10,
      tools: ['WhatsApp.Root.exe', 'EXCEL.EXE', 'NOI.exe'],
      // Los viernes la prenómina llega tarde y se rehace (ejemplo de la junta).
      ...(weekday === 5 ? { rework: 'CLIENT' as const } : {}),
      // Ejemplo de la spec §5.2: 40 min medidos + una llamada de 20 min con el cliente.
      ...(weekday === 3
        ? { adjust: { minutes: 20, reason: 'Llamada con el cliente para validar incidencias' } }
        : {}),
    },
    { client: RENACIDO, code: 11, minutes: 120 + (i % 2) * 25, tools: ['COI.exe', 'EXCEL.EXE'] },
    { client: PLANETA, code: 2, minutes: 60 + (i % 4) * 5, tools: ['chrome.exe', 'EXCEL.EXE'] },
    { client: RENACIDO, code: 14, minutes: 30, tools: ['meeting'] },
    { client: LUIS, code: 12, minutes: 45 + (i % 3) * 5, tools: ['EXCEL.EXE'] },
  ],
  'contador2@timetracker.test': (weekday, i) => [
    {
      client: PLANETA,
      code: 4, // FACTURACION Y COMPLEMENTO
      minutes: 80 + (i % 3) * 10,
      tools: ['SAE.exe', 'chrome.exe'],
      ...(weekday === 2 ? { rework: 'FIRM' as const } : {}),
    },
    { client: RENACIDO, code: 3, minutes: 110 + (i % 2) * 20, tools: ['EXCEL.EXE', 'NOI.exe'] },
    { client: VERONICA, code: 2, minutes: 55 + (i % 4) * 5, tools: ['chrome.exe'] },
    { client: BS, code: 6, minutes: 50, tools: ['SUA.exe', 'chrome.exe'] },
    { client: LUIS, code: 1, minutes: 25 + (i % 2) * 10, tools: ['chrome.exe'] },
  ],
};

/** UUID v5 de un texto: el mismo (usuario, día, posición) da siempre el mismo id. */
function demoId(email: string, day: string, index: number): string {
  const h = createHash('sha1').update(`timetracker-demo|${email}|${day}|${index}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** Los últimos `count` días hábiles antes de `today` (AAAA-MM-DD), del más viejo al más nuevo. */
function workdaysBefore(today: string, count: number): string[] {
  const out: string[] = [];
  const d = new Date(`${today}T12:00:00Z`);
  while (out.length < count) {
    d.setUTCDate(d.getUTCDate() - 1);
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6) out.unshift(d.toISOString().slice(0, 10));
  }
  return out;
}

function daysBefore(today: string, count: number): string[] {
  const d = new Date(`${today}T12:00:00Z`);
  return Array.from({ length: count }, () => {
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  });
}

async function main(): Promise<void> {
  const mode = process.argv.includes('--borrar')
    ? 'borrar'
    : process.argv.includes('--simular')
      ? 'simular'
      : 'cargar';
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const today = localToday();
    const emails = Object.keys(days);

    // Siempre se borran primero los de demo: recargar no duplica.
    const idsToErase = emails.flatMap((email) =>
      daysBefore(today, ERASE_WINDOW).flatMap((day) =>
        Array.from({ length: MAX_BLOCKS_PER_DAY }, (_, i) => demoId(email, day, i)),
      ),
    );
    if (mode !== 'simular') {
      const { count } = await prisma.block.deleteMany({ where: { id: { in: idsToErase } } });
      console.log(`Bloques de demo borrados: ${count}`);
    }
    if (mode === 'borrar') return;

    const users = await prisma.user.findMany({ where: { email: { in: emails } } });
    const processes = await prisma.process.findMany();
    const processByCode = new Map(processes.map((p) => [p.code, p.id]));
    const workdays = workdaysBefore(today, DAYS);

    let blocks = 0;
    let seconds = 0;
    for (const email of emails) {
      const user = users.find((u) => u.email === email);
      if (!user) throw new Error(`Falta el usuario ${email}: corre primero el seed`);
      for (const [i, day] of workdays.entries()) {
        const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
        for (const [index, plan] of days[email](weekday, i).entries()) {
          const processId = processByCode.get(plan.code);
          if (!processId) throw new Error(`Falta la actividad ${plan.code}: corre primero el seed`);
          const origin: BlockOrigin = plan.adjust ? 'ADJUSTED' : 'AUTO';
          const measured = plan.minutes * 60;
          const adjusted = plan.adjust ? measured + plan.adjust.minutes * 60 : null;
          blocks++;
          seconds += adjusted ?? measured;
          if (mode === 'simular') continue;
          await prisma.block.create({
            data: {
              id: demoId(email, day, index),
              userId: user.id,
              date: new Date(`${day}T00:00:00Z`),
              clientId: plan.client,
              processId,
              measuredSeconds: measured,
              adjustedSeconds: adjusted,
              adjustReason: plan.adjust?.reason ?? null,
              origin,
              status: 'CONFIRMED',
              confirmedAt: new Date(`${day}T23:30:00Z`), // 17:30 en México
              tools: plan.tools,
              isRework: !!plan.rework,
              reworkCause: plan.rework ?? null,
            },
          });
        }
      }
    }
    const verb = mode === 'simular' ? 'Se cargarían' : 'Cargados';
    console.log(
      `${verb} ${blocks} bloques confirmados (${(seconds / 3600).toFixed(1)} h) del ${workdays[0]} al ${workdays.at(-1)}, para ${emails.length} contadores.`,
    );
    console.log(`En Reportes, elige el rango ${workdays[0]} a ${today} para verlos todos.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
