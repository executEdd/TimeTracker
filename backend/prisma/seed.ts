// Siembra el catálogo de procesos (las 14 actividades del despacho).
// Clientes, usuarios, tarifas y costos se agregan en la tarea B1.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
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
    keywords: ['nomina', 'prenomina', 'timbrado', 'finiquito', 'aguinaldo', 'recibo de nomina'],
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
    keywords: ['poliza', 'conciliacion bancaria', 'auxiliar', 'contabilidad'],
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

async function main(): Promise<void> {
  for (const { code, ...data } of processes) {
    await prisma.process.upsert({
      where: { code },
      update: data,
      create: { code, ...data },
    });
  }
}

main().finally(() => prisma.$disconnect());
