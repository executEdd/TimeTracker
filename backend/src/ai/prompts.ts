// Lo que se le manda a la IA y cómo se lee lo que responde (decisión 010), en funciones puras para
// probarlas sin red. A la IA solo llegan programas, títulos de ventana, dominios y números ya
// sumados, con RFC, CURP y correos tapados; nunca rutas completas ni contenido de archivos.
import { z } from 'zod';
import * as compute from '../reports/compute';
import { redact } from './redact';

export type CatalogClient = {
  id: string;
  name: string;
  aliases: string[];
  aspelCompanies: string[];
};
export type CatalogProcess = { id: string; code: number; name: string; keywords: string[] };

/** Un evento del bloque, con lo que la IA puede ver de él. */
export type EventInput = {
  kind: string;
  startedAt: Date;
  endedAt: Date;
  processName: string | null;
  windowTitle: string | null;
  tabTitle: string | null;
  url: string | null;
  externalType: string | null;
  note: string | null;
};

/** Cuántas actividades distintas de un bloque se mandan como máximo. */
const MAX_LINES = 40;

const EXTERNAL_LABELS: Record<string, string> = {
  call: 'llamada',
  meeting: 'reunión',
  authority: 'visita de autoridad',
  out_of_office: 'salida',
};

/** Dominio de una URL (`www.sat.gob.mx`), sin ruta ni parámetros. */
export function hostOf(url: string | null): string | null {
  if (!url || url.startsWith('file:')) return null;
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
}

/**
 * Una línea por actividad distinta del bloque (programa, título y dominio), de la que más tiempo
 * tomó a la que menos: `- 12 min · EXCEL.EXE · "Prenomina_BS.xlsx - Excel"`.
 */
export function activityLines(events: EventInput[]): string[] {
  const groups = new Map<string, number>();
  for (const e of events) {
    const parts: string[] = [];
    if (e.kind === 'window') {
      parts.push(e.processName ?? 'programa desconocido');
      const title = e.tabTitle ?? e.windowTitle;
      if (title) parts.push(`"${redact(title)}"`);
      const host = hostOf(e.url);
      if (host) parts.push(host);
    } else if (e.kind === 'external') {
      parts.push(
        `fuera de la computadora: ${EXTERNAL_LABELS[e.externalType ?? ''] ?? 'actividad'}`,
      );
    } else if (e.kind === 'manual') {
      parts.push('registro manual');
    } else {
      parts.push('tiempo inactivo asignado');
    }
    if (e.note) parts.push(`nota: "${redact(e.note)}"`);
    const key = parts.join(' · ');
    const seconds = Math.max(0, (e.endedAt.getTime() - e.startedAt.getTime()) / 1000);
    groups.set(key, (groups.get(key) ?? 0) + seconds);
  }
  return [...groups.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_LINES)
    .map(([key, seconds]) => `- ${Math.max(1, Math.round(seconds / 60))} min · ${key}`);
}

/** Claves cortas para el catálogo: C1, C2… para clientes y A1…A14 (su número) para actividades. */
const clientKey = (index: number) => `C${index + 1}`;
const processKey = (p: CatalogProcess) => `A${p.code}`;

export function catalogText(clients: CatalogClient[], processes: CatalogProcess[]): string {
  const clientLines = clients.map((c, i) => {
    const extra = [
      c.aliases.length ? `alias: ${c.aliases.join(', ')}` : '',
      c.aspelCompanies.length ? `empresas en Aspel: ${c.aspelCompanies.join(', ')}` : '',
    ].filter(Boolean);
    return `${clientKey(i)}: ${c.name}${extra.length ? ` (${extra.join('; ')})` : ''}`;
  });
  const processLines = processes.map(
    (p) =>
      `${processKey(p)}: ${p.name}${p.keywords.length ? ` (palabras: ${p.keywords.join(', ')})` : ''}`,
  );
  return `Clientes:\n${clientLines.join('\n')}\n\nActividades:\n${processLines.join('\n')}`;
}

const ROLE = `Trabajas en TimeTracker, el registro automático del tiempo de un despacho contable en México.`;

export const SUGGEST_SYSTEM = `${ROLE} Te doy la actividad de un bloque de trabajo (programas, títulos de ventana y sitios web, con el tiempo de cada uno) y el catálogo de clientes y actividades del despacho. Di a qué cliente y a qué actividad corresponde el bloque.
Básate solo en lo que aparece: nombres, alias y empresas de Aspel de los clientes, nombres de archivos y sitios (sat.gob.mx, imss.gob.mx…). Si no hay forma de saber el cliente o la actividad, pon null en ese campo y confianza baja: no adivines.
El motivo es una sola frase en español que cite lo que lo indica.`;

export const suggestionSchema = z.object({
  cliente: z
    .string()
    .nullable()
    .describe('Clave del cliente (C1, C2…), o null si no se puede saber'),
  actividad: z
    .string()
    .nullable()
    .describe('Clave de la actividad (A1…A14), o null si no se puede saber'),
  confianza: z.enum(['alta', 'media', 'baja']),
  motivo: z.string().describe('Una frase en español: qué programas, títulos o sitios lo indican'),
});

export function suggestionPrompt(
  lines: string[],
  clients: CatalogClient[],
  processes: CatalogProcess[],
) {
  return `${catalogText(clients, processes)}\n\nActividad del bloque:\n${lines.join('\n')}`;
}

/** Pasa las claves que respondió la IA a ids del catálogo; una clave que no existe queda en null. */
export function parseSuggestion(
  output: z.infer<typeof suggestionSchema>,
  clients: CatalogClient[],
  processes: CatalogProcess[],
) {
  const client = clients.find((_, i) => clientKey(i) === output.cliente?.trim().toUpperCase());
  const process = processes.find((p) => processKey(p) === output.actividad?.trim().toUpperCase());
  return {
    client_id: client?.id ?? null,
    client_name: client?.name ?? null,
    process_id: process?.id ?? null,
    process_name: process?.name ?? null,
    confidence: client || process ? output.confianza : ('baja' as const),
    reason: output.motivo.trim(),
  };
}

export const DESCRIBE_SYSTEM = `${ROLE} Te doy la actividad de un bloque de trabajo (programas, títulos de ventana y sitios web, con el tiempo de cada uno). Escribe una nota corta, de máximo 200 caracteres, en español y en impersonal, que diga qué se hizo, para que el contador la revise y el despacho la use al justificar horas ante el cliente. Ejemplo: "Revisión de la prenómina en Excel y cálculo de la nómina en Aspel NOI."
No incluyas datos personales, montos ni nombres de personas, y no inventes nada que no aparezca.`;

export const descriptionSchema = z.object({
  nota: z.string().describe('La nota, máximo 200 caracteres'),
});

export function descriptionPrompt(lines: string[], client: string | null, process: string | null) {
  const context = [
    client ? `Cliente: ${client}` : 'Cliente: sin clasificar',
    process ? `Actividad: ${process}` : 'Actividad: sin clasificar',
  ].join('\n');
  return `${context}\n\nActividad del bloque:\n${lines.join('\n')}`;
}

/** La nota cabe en `Block.notes` (máximo 500 caracteres). */
export const noteOf = (output: z.infer<typeof descriptionSchema>) =>
  output.nota
    .trim()
    .replace(/^["“]|["”]$/g, '')
    .slice(0, 500);

export const EXPLAIN_SYSTEM = `${ROLE} Eres su analista financiero. Te doy en JSON la rentabilidad de sus clientes en un periodo (horas, costo, ingreso y margen en pesos) y, si te lo pido, el detalle de un cliente: horas por actividad, horas y costo por contador, reprocesos (por causa del cliente o del despacho) y su tarifa por hora.
Si hay un cliente en el detalle, explica por qué deja ganancia o pérdida; si no, explica qué clientes dejan pérdida en el periodo y por qué. Da las 2 o 3 causas principales con cifras y 2 o 3 cosas concretas que revisar (la tarifa, los reprocesos, quién lo atiende, las actividades que se llevan más horas).
Escribe en español, para la dirección del despacho, en viñetas que empiecen con "- ", sin títulos, en máximo 180 palabras. Usa solo los datos que te doy; si falta alguno (por ejemplo, una tarifa en 0), dilo.`;

const hoursOf = (seconds: number) => Math.round((seconds / 3600) * 100) / 100;

/**
 * Los números que necesita la explicación de rentabilidad, ya sumados. Sin `clientId`, solo la
 * tabla de clientes; con él, también su detalle. `null` si ese cliente no tiene bloques.
 */
export function explanationData(
  blocks: compute.ReportBlock[],
  rates: compute.Rate[],
  costs: Map<string, number>,
  from: string,
  to: string,
  clientId?: string,
) {
  const clientes = compute.profitability(blocks, rates, costs).map((r) => ({
    cliente: r.client_name,
    horas: hoursOf(r.seconds),
    costo: r.cost,
    ingreso: r.revenue,
    margen: r.margin,
    margen_pct: r.margin_pct,
  }));
  const periodo = { desde: from, hasta: to };
  if (!clientId) return { periodo, clientes };

  const mine = blocks.filter((b) => b.clientId === clientId);
  if (mine.length === 0) return null;
  const byUser = new Map<string, { contador: string; horas: number; costo: number }>();
  for (const b of mine) {
    const row = byUser.get(b.userId) ?? { contador: b.userName, horas: 0, costo: 0 };
    row.horas += b.seconds / 3600;
    row.costo += (b.seconds / 3600) * (costs.get(b.userId) ?? 0);
    byUser.set(b.userId, row);
  }
  const rework = compute.rework(mine)[0];
  return {
    periodo,
    clientes,
    cliente: {
      nombre: mine[0].clientName,
      tarifa_por_hora: compute.rateOn(rates, clientId, to),
      horas_por_actividad: compute
        .hours(mine, 'process')
        .map((r) => ({ actividad: r.name, horas: hoursOf(r.seconds) })),
      por_contador: [...byUser.values()].map((r) => ({
        contador: r.contador,
        horas: Math.round(r.horas * 100) / 100,
        costo: Math.round(r.costo * 100) / 100,
      })),
      reprocesos: {
        por_el_cliente: rework?.client_caused ?? 0,
        por_el_despacho: rework?.firm_caused ?? 0,
      },
    },
  };
}

export const ASK_SYSTEM = `${ROLE} Respondes preguntas sobre sus reportes: horas, actividades, reprocesos, tiempo no registrado y, si tienes esa herramienta, rentabilidad. Saca las cifras solo de las herramientas, nunca las inventes; solo cuentan los bloques confirmados en la revisión diaria. Las herramientas reciben fechas AAAA-MM-DD.
Responde en español, breve y directo, con las horas en formato h:mm y el dinero en pesos. Si la pregunta no se puede responder con las herramientas, dilo en una frase.`;

/** Contexto de cada pregunta: la fecha de hoy, quién pregunta y qué datos puede ver. */
export function askContext(today: string, role: string, name: string) {
  const scope =
    role === 'OPERATOR'
      ? `Quien pregunta es ${name}, contador: las herramientas solo le dan sus propios datos y no tiene rentabilidad. Si pregunta por otra persona, por todo el despacho o por costos, márgenes o tarifas, dile que con su cuenta solo puede ver su propio trabajo. Puedes ofrecerle sus propias cifras, diciendo claramente que son de ${name}; nunca las presentes como si fueran de otra persona.`
      : role === 'SUPERVISOR'
        ? `Quien pregunta es ${name}, de supervisión: las herramientas le dan las horas, actividades, reprocesos y tiempo no registrado de todo el despacho, pero no tiene rentabilidad. Si pregunta por costos, ingresos, márgenes o tarifas, dile que eso solo lo ve la administración.`
        : `Quien pregunta es ${name}, de administración: las herramientas le dan los datos de todo el despacho.`;
  return `Hoy es ${today} (hora de la Ciudad de México). ${scope}`;
}

/** Cambia `seconds` por `horas` (con 2 decimales) en lo que devuelve una herramienta. */
export function inHours(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(inHours);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) =>
        k === 'seconds' && typeof v === 'number' ? ['horas', hoursOf(v)] : [k, inHours(v)],
      ),
    );
  }
  return value;
}
