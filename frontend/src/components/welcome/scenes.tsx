// Escenas de la bienvenida: cada paso muestra en pequeño lo que hace TimeTracker. Se arman una sola
// vez al entrar al paso y se quedan quietas, sin volver a empezar (la de captura sigue recibiendo
// ventanas, pero su registro no se borra). Son decorativas: el texto del paso dice lo mismo. Con
// "reducir movimiento" aparecen ya completas.
import {
  Calculator,
  Check,
  Eye,
  EyeOff,
  FileText,
  Globe,
  type LucideIcon,
  Sheet,
} from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';
import { cx } from '../ui/cx';
import { base, fast } from '../ui/motion';

const at = (delay: number) => ({ ...base, delay });

// Colores de los procesos de la demo (Nóminas, Facturación, Impuestos), como en la revisión.
const NOMINA = '#2563eb';
const FACTURACION = '#16a34a';
const IMPUESTOS = '#dc2626';

const CARD_SHADOW = 'shadow-[inset_0_1px_0_rgb(255_255_255/0.04),0_12px_32px_-12px_rgb(0_0_0/0.6)]';

function AppIcon({ icon: Icon, size = 32 }: { icon: LucideIcon; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-raised-hover text-ink-2"
      style={{ width: size, height: size }}
    >
      <Icon size={size / 2} strokeWidth={1.75} />
    </span>
  );
}

// 1 · Tu tiempo se registra solo: las ventanas pasan al frente y Conti (a la derecha) las registra.

const WINDOWS: { icon: LucideIcon; title: string; app: string; time: string; log: string }[] = [
  {
    icon: Sheet,
    title: 'Prenomina_BS.xlsx - Excel',
    app: 'EXCEL.EXE',
    time: '10:02',
    log: 'EXCEL.EXE · Prenomina_BS.xlsx',
  },
  {
    icon: Calculator,
    title: 'Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV',
    app: 'Aspel NOI',
    time: '10:14',
    log: 'Aspel NOI · Empresa 04',
  },
  {
    icon: Globe,
    title: 'sat.gob.mx - Google Chrome',
    app: 'CHROME.EXE',
    time: '10:31',
    log: 'CHROME.EXE · sat.gob.mx',
  },
];
const WINDOW_MS = 2200;
// De la ventana al centro de Conti en el escenario de la bienvenida (Welcome.tsx, paso 1).
const TO_CONTI = { x: 318, y: 68 };

export function RecordScene() {
  const still = useReducedMotion();
  // Cuántas ventanas ya registró Conti.
  const [taken, setTaken] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setTaken((n) => n + 1), WINDOW_MS);
    return () => clearInterval(timer);
  }, [still]);
  const front = WINDOWS[taken % WINDOWS.length];
  const logged = still ? WINDOWS.length : Math.min(taken, WINDOWS.length);

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="grid h-15">
        <AnimatePresence initial={false}>
          <m.div
            key={taken}
            className={cx(
              'flex h-15 items-center gap-3 rounded-[14px] border border-line bg-raised px-4 [grid-area:1/1]',
              CARD_SHADOW,
            )}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            // Acelera al irse, como si Conti la jalara.
            exit={{
              ...TO_CONTI,
              opacity: 0,
              scale: 0.15,
              transition: { duration: 0.55, ease: [0.55, 0, 0.75, 0.2] },
            }}
            transition={base}
          >
            <AppIcon icon={front.icon} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-medium text-sm">{front.title}</span>
              <span className="text-ink-3 text-xs">{front.app}</span>
            </span>
          </m.div>
        </AnimatePresence>
      </div>
      <div className="flex flex-col gap-2 rounded-[14px] border border-line-strong border-dashed px-4 py-3.5">
        <span className="text-ink-3 text-xs">Registro de hoy</span>
        <ul className="flex flex-col gap-2 font-mono text-ink-2 text-xs">
          {WINDOWS.map((w, i) => (
            <m.li
              key={w.time}
              className="flex gap-3"
              initial={false}
              animate={i < logged ? { opacity: 1, y: 0 } : { opacity: 0, y: 4 }}
              // La línea aparece cuando la ventana llega a Conti.
              transition={at(i < logged ? 0.35 : 0)}
            >
              <span className="text-ink-3">{w.time}</span>
              {w.log}
            </m.li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// 2 · Reconoce de qué cliente es: el alias «BS» como palabra completa sí cuenta; dentro de otra
// palabra, no.

/** Resaltado que crece de izquierda a derecha bajo el texto. */
function Mark({ delay, children }: { delay: number; children: ReactNode }) {
  return (
    <span className="relative px-px">
      <m.span
        aria-hidden
        className="absolute inset-0 origin-left rounded-[3px] bg-accent/40"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={at(delay)}
      />
      <span className="relative">{children}</span>
    </span>
  );
}

/** «BS» dentro de otra palabra: se marca en ámbar un momento y luego se tacha. */
function Miss({ delay, children }: { delay: number; children: ReactNode }) {
  const ring = (alpha: number) => `0 0 0 1.5px rgb(240 179 90 / ${alpha})`;
  return (
    <m.span
      className="relative rounded-[3px] px-px"
      initial={{ boxShadow: ring(0), color: '#a1a1a6' }}
      animate={{
        boxShadow: [ring(0), ring(1), ring(1), ring(0)],
        color: ['#a1a1a6', '#f0b35a', '#f0b35a', '#85858b'],
      }}
      transition={{ duration: 1.1, times: [0, 0.2, 0.65, 1], delay }}
    >
      {children}
      <m.span
        aria-hidden
        className="absolute inset-x-0 top-1/2 h-px origin-left bg-ink-3"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={at(delay + 0.85)}
      />
    </m.span>
  );
}

const fadeUp = (delay: number) => ({
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: at(delay),
});

export function ClientScene() {
  return (
    <div className="flex w-full flex-col items-center">
      <div className="flex h-13 w-full items-center gap-3 rounded-[14px] border border-line bg-raised px-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]">
        <AppIcon icon={Sheet} size={28} />
        <span className="font-medium text-[15px]">
          Prenomina_<Mark delay={0.5}>BS</Mark>.xlsx - Excel
        </span>
      </div>
      <m.div
        className="h-7 w-0.5 origin-top bg-accent"
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={at(0.9)}
      />
      <m.div
        className="flex h-9 items-center gap-2 rounded-full border border-accent/35 bg-accent/8 px-4"
        {...fadeUp(1.15)}
      >
        <span className="size-2 rounded-full" style={{ backgroundColor: NOMINA }} />
        <span className="font-semibold text-sm">BS Ecológico · NOMINA</span>
      </m.div>
      <m.p className="mt-2.5 text-ink-3 text-xs" {...fadeUp(1.35)}>
        Regla: alias «BS» como palabra completa
      </m.p>
      <div className="my-5 h-px w-full bg-line" />
      <div className="flex h-11 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4">
        <FileText size={15} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        <span className="text-ink-2 text-sm">
          O<Miss delay={2.2}>BS</Miss>ERVACIONES.docx - Word
        </span>
      </div>
      <m.p className="mt-2.5 text-ink-3 text-xs" {...fadeUp(3.15)}>
        «BS» dentro de otra palabra: no cuenta
      </m.p>
    </div>
  );
}

// 3 · Tú confirmas tu día: los bloques se marcan uno por uno y el día queda sellado.

const BLOCKS = [
  { color: NOMINA, name: 'BS Ecológico · NOMINA', time: '1:05', at: 0.6 },
  { color: FACTURACION, name: 'Planeta · FACTURACION Y COMPLEMENTO', time: '0:20', at: 1.15 },
  {
    color: IMPUESTOS,
    name: 'BS Ecológico · IMPUESTOS FEDERALES Y ESTATALES',
    time: '0:50',
    at: 1.7,
  },
];

/** Segundos hasta el sello de "Día confirmado": Conti se alegra en ese momento (Welcome.tsx). */
export const CONFIRMED_AT = 2.5;

function Tick({ delay }: { delay: number }) {
  return (
    <span className="relative grid size-4 shrink-0 place-items-center rounded-[5px] border border-line-strong bg-raised">
      <m.span
        className="absolute -inset-px rounded-[5px] bg-accent"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ ...fast, delay }}
      />
      <m.span
        className="relative grid text-page"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ ...fast, delay: delay + 0.06 }}
      >
        <Check size={10} strokeWidth={4} />
      </m.span>
    </span>
  );
}

export function ConfirmScene() {
  return (
    <div className="surface-edge flex w-full flex-col gap-1.5 rounded-2xl border border-line bg-surface px-5 py-4.5">
      <div className="relative mb-2 flex h-3 gap-0.5 overflow-hidden rounded-full bg-raised">
        <span style={{ flex: 65, backgroundColor: NOMINA }} />
        <span style={{ flex: 20, backgroundColor: FACTURACION }} />
        <span style={{ flex: 50, backgroundColor: IMPUESTOS }} />
        <span style={{ flex: 45 }} />
        {/* Un brillo recorre la barra justo antes del sello. */}
        <m.span
          aria-hidden
          className="absolute inset-y-0 left-0 w-1/4 bg-linear-to-r from-transparent via-[rgb(255_246_222/0.55)] to-transparent"
          initial={{ x: '-120%', opacity: 0 }}
          animate={{ x: '420%', opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1, ease: 'easeInOut', delay: CONFIRMED_AT - 0.6 }}
        />
      </div>
      {BLOCKS.map((b) => (
        <div key={b.name} className="flex h-10 items-center gap-3">
          <Tick delay={b.at} />
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: b.color }} />
          <span className="min-w-0 flex-1 truncate text-sm">{b.name}</span>
          <span className="font-mono text-[13px] tabular-nums">{b.time}</span>
        </div>
      ))}
      <div className="mt-1.5 flex items-center justify-between gap-3 border-line border-t pt-3.5">
        <span className="text-[13px] text-ink-2">
          Total <span className="font-mono text-ink tabular-nums">2:15</span>
        </span>
        <m.span
          className="flex h-7.5 items-center gap-1.5 rounded-lg border-[1.5px] border-accent px-3 font-semibold text-[13px] text-accent"
          initial={{ opacity: 0, scale: 1.3, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: -3 }}
          transition={{ ...fast, delay: CONFIRMED_AT }}
        >
          <Check size={14} strokeWidth={2.5} />
          Día confirmado
        </m.span>
      </div>
    </div>
  );
}

// 4 · Lo que ve, y lo que nunca ve: lo que sí registra aparece; lo que nunca, se tacha.

const SEES = [
  { label: 'Programa', value: 'EXCEL.EXE', mono: true },
  { label: 'Título de la ventana', value: 'Prenomina_BS.xlsx - Excel', mono: false },
  { label: 'Ruta del archivo', value: 'Z:\\Clientes\\BS_ECOLOGICO\\', mono: true },
  { label: 'Página', value: 'sat.gob.mx', mono: true },
];
const NEVER = [
  'Capturas de pantalla',
  'Las teclas que escribes',
  'El contenido de celdas y documentos',
  'Tus mensajes y correos',
];

export function PrivacyScene() {
  return (
    <div className="grid w-full grid-cols-2 gap-4">
      <section className="surface-edge flex flex-col gap-2 rounded-2xl border border-line bg-surface px-5 py-4.5">
        <h3 className="flex items-center gap-2 font-semibold text-[13px]">
          <Eye size={15} strokeWidth={1.75} className="text-accent" />
          Lo que sí registra
        </h3>
        {SEES.map((s, i) => (
          <m.div
            key={s.label}
            className="flex flex-col gap-0.5"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={at(0.15 + i * 0.1)}
          >
            <span className="text-ink-3 text-xs">{s.label}</span>
            <span className={cx('text-[13px]', s.mono && 'font-mono')}>{s.value}</span>
          </m.div>
        ))}
      </section>
      <section className="surface-edge flex flex-col gap-1 rounded-2xl border border-line bg-surface px-5 py-4.5">
        <h3 className="mb-1.5 flex items-center gap-2 font-semibold text-[13px]">
          <EyeOff size={15} strokeWidth={1.75} className="text-ink-2" />
          Lo que nunca registra
        </h3>
        {NEVER.map((n, i) => (
          <div key={n} className="relative self-start py-1.5 text-ink-2 text-sm">
            {n}
            <m.span
              aria-hidden
              className="absolute -inset-x-0.5 top-1/2 h-[1.5px] origin-left bg-ink"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={at(0.45 + i * 0.2)}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
