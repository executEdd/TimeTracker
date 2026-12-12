// Datos de demo: las 14 actividades del despacho, usuarios con su costo y clientes con su tarifa.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcryptjs';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

type ProcessSeed = {
  code: number;
  name: string;
  color: string;
  executables?: string[];
  keywords?: string[];
  urlPatterns?: string[];
  isExternal?: boolean;
};

const processes: ProcessSeed[] = [
  {
    code: 1,
    name: 'CONSTANCIA DE SITUACION FISCAL Y 32-D (IMSS-SAT-INFO)',
    color: '#64748b',
    keywords: ['constancia', 'situacion fiscal', 'csf', '32-d', '32d', 'opinion de cumplimiento'],
  },
  {
    code: 2,
    name: 'IMPUESTOS FEDERALES Y ESTATALES',
    color: '#dc2626',
    keywords: ['declaracion', 'pago provisional', 'isr', 'iva', 'isn', 'impuesto sobre nomina'],
    urlPatterns: ['sat.gob.mx'],
  },
  {
    code: 3,
    name: 'NOMINA',
    color: '#2563eb',
    executables: ['NOI.exe'],
    keywords: [
      'noi',
      'nomina',
      'prenomina',
      'timbrado',
      'finiquito',
      'aguinaldo',
      'recibo de nomina',
    ],
  },
  {
    code: 4,
    name: 'FACTURACION Y COMPLEMENTO',
    color: '#16a34a',
    executables: ['SAE.exe', 'FACTURE.exe'],
    keywords: ['factura', 'cfdi', 'complemento de pago', 'rep', 'xml'],
  },
  {
    code: 5,
    name: 'INFORMATIVA FEDERAL DIOT',
    color: '#9333ea',
    keywords: ['diot'],
  },
  {
    code: 6,
    name: 'S.S. SUA-SIPARE-IDSE-CONCILIACION',
    color: '#0891b2',
    executables: ['SUA.exe'],
    keywords: ['sua', 'sipare', 'idse', 'cuotas', 'conciliacion imss', 'emision'],
    urlPatterns: ['idse.imss.gob.mx', 'sipare.imss.gob.mx'],
  },
  {
    code: 7,
    name: 'MOVIMIENTOS IMSS',
    color: '#0d9488',
    keywords: ['alta imss', 'baja imss', 'modificacion de salario', 'movimientos afiliatorios'],
    urlPatterns: ['imss.gob.mx'],
  },
  {
    code: 8,
    name: 'CONTABILIDAD ELECTRONICA',
    color: '#ca8a04',
    keywords: ['contabilidad electronica', 'balanza', 'catalogo de cuentas', 'polizas xml'],
  },
  {
    code: 9,
    name: 'INFORMATIVAS S.S. ICSOE-SISUB-SIROC',
    color: '#4f46e5',
    keywords: ['icsoe', 'sisub', 'siroc'],
    urlPatterns: ['infonavit.org.mx'],
  },
  {
    code: 10,
    name: 'ESTADOS FINANCIEROS',
    color: '#be185d',
    keywords: ['estados financieros', 'balance general', 'estado de resultados'],
  },
  {
    code: 11,
    name: 'CONTABILIDAD',
    color: '#a16207',
    executables: ['COI.exe'],
    keywords: ['coi', 'poliza', 'conciliacion bancaria', 'auxiliar', 'contabilidad'],
  },
  {
    code: 12,
    name: 'PAPELES DE TRABAJO - DETERM. DE IMPUESTOS',
    color: '#ea580c',
    keywords: [
      'papel de trabajo',
      'papeles de trabajo',
      'determinacion',
      'calculo isr',
      'calculo iva',
    ],
  },
  {
    code: 13,
    name: 'MEDIOS DE DEFENSA',
    color: '#7f1d1d',
    keywords: ['recurso de revocacion', 'juicio', 'requerimiento', 'aclaracion', 'defensa fiscal'],
  },
  {
    code: 14,
    name: 'ATENCION A CLIENTE - REUNION',
    color: '#475569',
    keywords: ['reunion', 'junta', 'llamada'],
    isExternal: true,
  },
];

// Costo por hora (MXN) de cada usuario. Contraseña de todos: demo123.
const users = [
  { email: 'admin@timetracker.test', name: 'Administrador', role: 'ADMIN', hourlyCost: 400 },
  { email: 'contador1@timetracker.test', name: 'Contador 1', role: 'OPERATOR', hourlyCost: 250 },
  { email: 'contador2@timetracker.test', name: 'Contador 2', role: 'OPERATOR', hourlyCost: 200 },
] as const;

// Tarifa por hora (MXN). Renacido cobra menos de lo que cuesta atenderlo: sale con pérdida.
// Los id son fijos para que el seed se pueda correr varias veces.
const clients = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'BS Ecológico',
    type: 'MORAL',
    aliases: ['BS'],
    folderPaths: ['Z:\\Clientes\\BS_ECOLOGICO'],
    aspelCompanies: ['Empresa 04'],
    hourlyRate: 600,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Planeta',
    type: 'MORAL',
    aliases: ['PLANETA'],
    folderPaths: ['Z:\\Clientes\\PLANETA'],
    aspelCompanies: [],
    hourlyRate: 450,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Renacido',
    type: 'MORAL',
    aliases: ['RENACIDO'],
    folderPaths: ['Z:\\Clientes\\RENACIDO'],
    aspelCompanies: [],
    hourlyRate: 150,
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Luis Fernández',
    type: 'FISICA',
    aliases: ['LUIS FERNANDEZ'],
    folderPaths: ['Z:\\Clientes\\LUIS_FERNANDEZ'],
    aspelCompanies: [],
    hourlyRate: 350,
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    name: 'Verónica Téllez',
    type: 'FISICA',
    aliases: ['VERONICA TELLEZ'],
    folderPaths: ['Z:\\Clientes\\VERONICA_TELLEZ'],
    aspelCompanies: [],
    hourlyRate: 300,
  },
] as const;

async function main(): Promise<void> {
  for (const { code, ...data } of processes) {
    await prisma.process.upsert({
      where: { code },
      update: data,
      create: { code, ...data },
    });
  }

  // Sin los datos del despacho no hay aviso de privacidad y el agente no captura. No pisa los que haya.
  await prisma.setting.upsert({
    where: { key: 'privacy_notice' },
    update: {},
    create: {
      key: 'privacy_notice',
      value: JSON.stringify({
        firm_name: 'Despacho Demo',
        address: 'Av. Reforma 1, Ciudad de México',
        contact_email: 'privacidad@timetracker.test',
        full_notice_url: '',
      }),
    },
  });

  const passwordHash = await hash('demo123', 10);
  for (const { hourlyCost, ...data } of users) {
    const user = await prisma.user.upsert({
      where: { email: data.email },
      update: { ...data, passwordHash },
      create: { ...data, passwordHash },
    });
    await prisma.userCost.upsert({
      where: { userId: user.id },
      update: { hourlyCost },
      create: { userId: user.id, hourlyCost },
    });
  }

  for (const { hourlyRate, ...client } of clients) {
    const data = {
      ...client,
      aliases: [...client.aliases],
      folderPaths: [...client.folderPaths],
      aspelCompanies: [...client.aspelCompanies],
    };
    await prisma.client.upsert({ where: { id: client.id }, update: data, create: data });
    await prisma.clientRate.upsert({
      where: { id: client.id },
      update: { hourlyRate },
      create: { id: client.id, clientId: client.id, hourlyRate, validFrom: new Date('2026-01-01') },
    });
  }
}

main().finally(() => prisma.$disconnect());
