// Mini panel del ícono en la bandeja (ventana `tray`).
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ArrowUpRight, Landmark, type LucideIcon, Phone, Plus, Power, Users } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AuraCristalElement, AuraState } from '../aura/aura';
import {
  type ActivityNow,
  commands,
  type Detected,
  type ExternalKind,
  events,
  type IdleAsk,
  type SessionUser,
  type TodaySummary,
} from '../bindings';
import { ExternalRunning, ExternalStart, externalLabel, useExternal } from './ExternalActivity';
import IdleQuestion from './IdleQuestion';
import { ManualForm } from './ManualActivity';
import PrivacyNotice, { usePrivacy } from './PrivacyNotice';
import QuitConfirm from './QuitConfirm';

// En el navegador (sin Tauri) se muestran datos de ejemplo para revisar el diseño.
const previewToday: TodaySummary = { total_seconds: 5 * 3600 + 12 * 60, unclassified_blocks: 3 };
const previewDetected: Detected = {
  client_name: 'BS Ecológico',
  process_name: 'NOMINA',
  process_color: '#2563eb',
};

// "Hoy" (D2.8): total del día y bloques sin clasificar, cada minuto. `null` mientras no llega.
function useTodaySummary(signedIn: boolean) {
  const [today, setToday] = useState<TodaySummary | null>(isTauri() ? null : previewToday);
  useEffect(() => {
    if (!isTauri() || !signedIn) return;
    const load = () =>
      commands
        .todaySummary()
        .then(setToday)
        .catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [signedIn]);
  return today;
}

// "Ahora" (D2.8): cliente y proceso que el backend detecta. Se pide al cambiar de ventana,
// como máximo cada 5 s; si la ventana cambia antes, se pide al cumplirse los 5 s.
function useDetected(windowKey: string, active: boolean) {
  const [detected, setDetected] = useState<Detected | null>(isTauri() ? null : previewDetected);
  const lastCall = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: windowKey es el disparador (cambió la ventana).
  useEffect(() => {
    if (!isTauri()) return;
    if (!active) {
      setDetected(null);
      return;
    }
    let cancelled = false;
    const wait = Math.max(0, lastCall.current + 5000 - Date.now());
    const timer = setTimeout(() => {
      lastCall.current = Date.now();
      commands
        .classifyNow()
        .then((d) => {
          if (!cancelled) setDetected(d);
        })
        .catch(() => {
          if (!cancelled) setDetected(null);
        });
    }, wait);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [windowKey, active]);
  return detected;
}

// Sin conexión, con tantos eventos sin enviar (varias horas de trabajo) el personaje avisa.
const MANY_PENDING = 100;

// En el navegador (sin Tauri) no hay captura: se muestra un ejemplo para revisar el diseño.
const previewActivity: ActivityNow = {
  state: 'active',
  process_name: 'EXCEL.EXE',
  window_title: 'Prenomina_BS.xlsx - Excel',
  tab_title: null,
  url: null,
  file_path: null,
  since_ms: Date.now() - (42 * 60 + 17) * 1000,
};

// Lo que el agente registra ahora: lo pide al abrirse y luego escucha los cambios.
function useActivityNow() {
  const [activity, setActivity] = useState<ActivityNow | null>(isTauri() ? null : previewActivity);
  useEffect(() => {
    if (!isTauri()) return;
    commands.currentActivity().then(setActivity);
    const unlisten = events.activityNow.listen((e) => setActivity(e.payload));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  return activity;
}

// En el navegador, `?login` muestra el formulario de inicio de sesión.
const previewUser: SessionUser | null = new URLSearchParams(location.search).has('login')
  ? null
  : { name: 'Contador 1', email: 'contador1@timetracker.test' };

// Quién tiene la sesión iniciada: `undefined` mientras se pregunta, `null` si hay que pedir login.
function useSession() {
  const [user, setUser] = useState<SessionUser | null | undefined>(
    isTauri() ? undefined : previewUser,
  );
  useEffect(() => {
    if (!isTauri()) return;
    commands.sessionUser().then(setUser);
    const unlisten = events.sessionChanged.listen((e) => setUser(e.payload.user ?? null));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  return user;
}

// En el navegador, `?inactivo` muestra la pregunta por 25 minutos de ausencia (y otra más).
const previewIdle: IdleAsk | null = new URLSearchParams(location.search).has('inactivo')
  ? { started_ms: Date.now() - 25 * 60_000, ended_ms: Date.now(), remaining: 2 }
  : null;

// Tiempo inactivo que falta responder (D2.6): lo pide al abrirse y luego escucha los cambios.
function usePendingIdle() {
  const [ask, setAsk] = useState<IdleAsk | null>(isTauri() ? null : previewIdle);
  useEffect(() => {
    if (!isTauri()) return;
    commands.pendingIdle().then(setAsk);
    const unlisten = events.idleAsked.listen((e) => setAsk(e.payload.ask ?? null));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  return [ask, setAsk] as const;
}

// Dominio de la URL, sin "www." (ej. "sat.gob.mx").
function host(url?: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

const absentLabel: Record<ActivityNow['state'], string> = {
  active: 'Esperando actividad…',
  idle: 'Inactivo',
  locked: 'Sesión bloqueada',
  paused: 'Captura en pausa',
  off_hours: 'Fuera de horario',
  notice_pending: 'Sin registrar',
};

// Un clic con el mouse no deja el botón enfocado: el contorno de foco (que WebKitGTK y a
// veces WebView2 muestran también tras un clic) queda solo para quien navega con el teclado.
const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

// "Ver mi día": la ventana Dashboard, que empieza en la revisión diaria. Si falla, el motivo queda
// en el log del agente.
function openDay() {
  if (isTauri()) commands.openDashboard();
}

// Lo que responde al usuario va con un resorte sin rebote: llega sin pasarse y, si se interrumpe,
// sigue desde donde va. La curva `ease` queda para la presentación, que nadie interrumpe.
const ease = [0.22, 1, 0.36, 1] as const;
const fast = { type: 'spring', bounce: 0, duration: 0.2 } as const;
const base = { type: 'spring', bounce: 0, duration: 0.35 } as const;

// Entrada al abrir el recuadro: las secciones suben 6 px y aparecen en cascada.
const panel = { hidden: {}, show: { transition: { staggerChildren: 0.04 } } };
const section = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: base },
};

// Presentación al abrir el recuadro por primera vez: el personaje, grande y al centro, pasa
// por los estados que usa el agente (saludo, escuchando, pensando, dormido y celebrando) y luego
// sube a su lugar mientras aparece el resto.
const INTRO: [AuraState, number][] = [
  ['hello', 0],
  ['listen', 1100],
  ['think', 1900],
  ['sleep', 2800],
  ['happy', 3900],
];
const INTRO_MS = 4900;
const INTRO_SCALE = 1.5;

const pad = (n: number) => String(n).padStart(2, '0');

function clock(seconds: number) {
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function hoursMinutes(seconds: number) {
  return `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m`;
}

function usePaused() {
  // El agente empieza en pausa. En el navegador, `?pausa` lo muestra así.
  const [paused, setPaused] = useState(
    isTauri() || new URLSearchParams(location.search).has('pausa'),
  );
  useEffect(() => {
    if (!isTauri()) return;
    commands.isPaused().then(setPaused);
    const unlisten = events.pauseChanged.listen((e) => setPaused(e.payload.paused));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const toggle = () => {
    if (isTauri()) commands.setPaused(!paused);
    else setPaused(!paused);
  };
  return [paused, toggle] as const;
}

// Cuánto se despide Aura antes de cerrar el agente.
const GOODBYE_MS = 1200;

function useElapsed(since: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - since) / 1000));
}

// En el navegador (sin Tauri), `?estado=think` fija el estado del personaje para revisar el diseño.
const previewState = isTauri()
  ? null
  : (new URLSearchParams(location.search).get('estado') as AuraState | null);

export default function TrayMenu() {
  const [paused, togglePause] = usePaused();
  const [listening, setListening] = useState(false);
  const user = useSession();
  const signedOut = user === null;
  const privacy = usePrivacy();
  const noticePending = !!user && privacy.state !== 'accepted';
  const [idleAsk, setIdleAsk] = usePendingIdle();
  const activity = useActivityNow();
  const elapsed = useElapsed(activity?.since_ms ?? Date.now());
  // Botones rápidos (D2.7): la actividad en curso y el botón que se está empezando.
  const [external, setExternal] = useExternal();
  const [startingKind, setStartingKind] = useState<ExternalKind | null>(null);
  // Formulario de actividad manual (D2.9).
  const [manualOpen, setManualOpen] = useState(false);
  // "Cerrar TimeTracker": la pregunta ocupa el panel hasta confirmar o volver.
  const [quitting, setQuitting] = useState(false);
  const externalElapsed = useElapsed(external?.started_ms ?? Date.now());
  const aura = useRef<AuraCristalElement>(null);

  // Cuando cambia la ventana, el personaje "te cuenta" el cambio.
  // Cambia solo cuando empieza otra actividad (no por un indicador animado en el título).
  const windowKey = `${activity?.process_name}|${activity?.since_ms}`;
  const lastWindowKey = useRef(windowKey);
  useEffect(() => {
    if (lastWindowKey.current !== windowKey && activity?.process_name && !introRef.current) {
      aura.current?.play('talk', 1500);
    }
    lastWindowKey.current = windowKey;
  }, [windowKey, activity?.process_name]);

  // Datos reales del panel (D2.8). El título cuenta para el "Ahora": en Excel cambia de libro
  // sin cambiar de programa.
  const today = useTodaySummary(!!user);
  const detected = useDetected(
    `${windowKey}|${activity?.window_title}|${activity?.tab_title}`,
    activity?.state === 'active' && !!activity.process_name && !!user,
  );

  // Sin nadie frente a la computadora (inactivo o sesión bloqueada), fuera del horario del
  // despacho o sin aceptar el aviso de privacidad no se registra nada.
  const away = !!activity && activity.state !== 'active' && activity.state !== 'paused';

  // Estado de fondo: grabando (los ojos siguen el cursor), dormido en pausa o sin nadie
  // (al volver despierta solo), o atento a los botones rápidos. Los momentos breves
  // (saludar, alegrarse) van con `play`. `alert` llega con el aviso de inactividad (D2.6).
  // Presentación (solo la primera vez que se abre, y sin ella si Windows pide reducir
  // movimiento): estados de INTRO con el personaje al centro y el resto oculto.
  const reduceMotion = useReducedMotion();
  const [introPending, setIntro] = useState(!reduceMotion);
  // Si el panel se abre por primera vez estando inactivo (por ejemplo, desde el aviso "¿Sigues
  // ahí?") o para preguntar por el tiempo inactivo, no hay presentación: Aura aparece directo
  // en su lugar. Se calcula en el render (y no solo con un efecto) para que, si ya se sabe al
  // abrir, el recuadro entre normal desde el primer cuadro.
  // Espera a que haya sesión y aviso aceptado: es lo primero que se ve después de entrar.
  const absent = activity?.state === 'idle' || activity?.state === 'locked';
  const intro = introPending && !!user && !noticePending && !absent && !idleAsk;
  // El panel se crea oculto: la presentación empieza cuando de verdad se muestra.
  const [shown, setShown] = useState(!isTauri());
  const introRunning = intro && shown;
  const [introState, setIntroState] = useState<AuraState>('hello');
  const introRef = useRef(intro);
  introRef.current = intro;
  useEffect(() => {
    if (!introRunning) return;
    const timers = INTRO.map(([s, at]) => setTimeout(() => setIntroState(s), at));
    timers.push(setTimeout(() => setIntro(false), INTRO_MS));
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [introRunning]);

  // Una vez cancelada, la presentación no vuelve aunque se responda la pregunta.
  useEffect(() => {
    if (absent || idleAsk) setIntro(false);
  }, [absent, idleAsk]);

  // Distancia del lugar del personaje al centro del recuadro, medida antes de pintar.
  const mainRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    if (!intro) return;
    const main = mainRef.current?.getBoundingClientRect();
    const slot = slotRef.current?.getBoundingClientRect();
    if (main && slot) setLift(main.top + main.height / 2 - (slot.top + slot.height / 2));
  }, [intro]);

  const state: AuraState =
    previewState ??
    (intro
      ? introState
      : quitting
        ? 'sleep'
        : signedOut || noticePending || (idleAsk && !away) || startingKind || manualOpen
          ? 'listen'
          : external
            ? 'idle'
            : paused || away
              ? 'sleep'
              : listening
                ? 'listen'
                : 'idle');

  // Saluda cada vez que se abre el recuadro, salvo en pausa (sigue dormido) o durante la
  // presentación (que ya empieza saludando).
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!introRef.current) aura.current?.play('hello', 2500);
    if (!isTauri()) return;
    const unlisten = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      // Al ocultarse queda listo para repetir la entrada la próxima vez que se abra.
      setOpen(focused);
      if (focused) setShown(true);
      if (!focused) setQuitting(false);
      if (focused && !pausedRef.current && !introRef.current) aura.current?.play('hello', 2500);
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  // Envío al backend (D2.5): piensa mientras envía y se alegra cuando llega. Avisa si la sesión
  // venció o si se acumulan muchos eventos sin conexión. Dormido (pausa o ausente) no se mueve,
  // salvo para avisar.
  const restingRef = useRef(false);
  restingRef.current = paused || away;
  useEffect(() => {
    if (!isTauri()) return;
    const unlisten = events.syncChanged.listen(({ payload: { phase, pending } }) => {
      const quiet = introRef.current || restingRef.current;
      if (phase === 'expired' || (phase === 'failed' && pending >= MANY_PENDING)) {
        if (!introRef.current) aura.current?.play('alert', 2500);
      } else if (phase === 'sending' && !quiet) {
        aura.current?.play('think', 1500);
      } else if (phase === 'sent' && !quiet) {
        aura.current?.play('happy', 2000);
      }
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  // Al reanudar, el personaje despierta solo (gesto de aura-cristal al salir de `sleep`).

  const status = noticePending
    ? absentLabel.notice_pending
    : external
      ? externalLabel[external.kind]
      : paused
        ? 'En pausa'
        : away
          ? absentLabel[activity?.state ?? 'idle']
          : 'Grabando';
  const nowKey = paused
    ? 'paused'
    : activity?.state === 'active' && activity.process_name
      ? `active|${activity.since_ms}`
      : (activity?.state ?? 'active');

  return (
    <m.main
      ref={mainRef}
      variants={panel}
      initial="hidden"
      animate={open && !intro ? 'show' : 'hidden'}
      className="surface-edge mx-auto flex h-[440px] w-[320px] select-none flex-col overflow-hidden rounded-2xl border border-white/8 bg-surface p-4 text-ink text-sm"
    >
      <m.header variants={section} className="flex h-8 items-center gap-2 text-xs">
        <span className="flex-1 font-medium text-ink-2">TimeTracker</span>
        {/* Lo nuevo y lo viejo ocupan la misma celda y se cruzan: nunca queda un hueco. */}
        <span className="grid justify-items-end">
          <AnimatePresence initial={false}>
            <m.span
              key={status}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={base}
              className={`flex items-center gap-1.5 [grid-area:1/1] ${status === 'Grabando' ? 'text-accent' : 'text-ink-3'}`}
            >
              {status === 'Grabando' && (
                <span className="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
              )}
              {status}
            </m.span>
          </AnimatePresence>
        </span>
        <m.button
          onMouseDown={noFocusOnClick}
          type="button"
          onClick={togglePause}
          whileTap={{ scale: 0.92 }}
          title={paused ? 'Reanudar la captura' : 'Pausar la captura'}
          aria-label={paused ? 'Reanudar la captura' : 'Pausar la captura'}
          className={`grid size-8 place-items-center rounded-full transition-colors hover:bg-white/6 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent ${
            paused ? 'text-ink' : 'text-ink-2'
          }`}
        >
          <PlayPauseIcon paused={paused} />
        </m.button>
        <m.button
          onMouseDown={noFocusOnClick}
          type="button"
          onClick={() => setQuitting(true)}
          whileTap={{ scale: 0.92 }}
          title="Cerrar TimeTracker"
          aria-label="Cerrar TimeTracker"
          className={`grid size-8 place-items-center rounded-full transition-colors hover:bg-white/6 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-accent ${
            quitting ? 'text-red-400' : 'text-ink-2'
          }`}
        >
          <Power size={16} strokeWidth={1.75} />
        </m.button>
      </m.header>

      {/* Durante la presentación está al centro y más grande; al terminar sube a su lugar. */}
      <div ref={slotRef} className="relative z-10 grid flex-1 place-items-center">
        {/* Cuando el contenido de abajo cambia de alto (la pregunta de cerrar, los formularios),
            el personaje se desliza a su nuevo centro en vez de saltar. */}
        <m.div layout="position" transition={{ type: 'spring', bounce: 0, duration: 0.5 }}>
          <m.div
            initial={false}
            animate={intro ? { y: lift, scale: INTRO_SCALE } : { y: 0, scale: 1 }}
            transition={intro ? { duration: 0 } : { duration: 0.8, ease }}
          >
            <button
              onMouseDown={noFocusOnClick}
              type="button"
              aria-label="Agente de TimeTracker"
              onClick={() => aura.current?.play('happy', 2000)}
              className="rounded-full focus-visible:outline-2 focus-visible:outline-accent"
            >
              {/* Más chica con el formulario manual o el aviso abiertos, para que quepan. */}
              <aura-cristal
                ref={aura}
                state={state}
                size={manualOpen || noticePending ? '88px' : '144px'}
                follow=""
              />
            </button>
          </m.div>
        </m.div>
      </div>

      {quitting ? (
        <m.div variants={section}>
          <QuitConfirm
            onCancel={() => setQuitting(false)}
            onConfirm={() => {
              // Aura se despide y después se cierra el agente (en el navegador solo se despide).
              aura.current?.play('hello', GOODBYE_MS);
              setTimeout(() => {
                if (isTauri()) commands.quit();
                else setQuitting(false);
              }, GOODBYE_MS);
            }}
          />
        </m.div>
      ) : signedOut ? (
        <m.div variants={section}>
          <p className="mb-3 text-center text-ink-2 text-xs">Entra para empezar a registrar</p>
          <m.button
            type="button"
            onMouseDown={noFocusOnClick}
            onClick={openDay}
            whileTap={{ scale: 0.97 }}
            className="h-9 w-full rounded-full bg-accent font-medium text-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            Iniciar sesión
          </m.button>
        </m.div>
      ) : noticePending ? (
        <m.div variants={section}>
          <PrivacyNotice privacy={privacy} />
        </m.div>
      ) : idleAsk && !away ? (
        <m.div variants={section}>
          <IdleQuestion
            key={idleAsk.started_ms}
            ask={idleAsk}
            onAnswered={() => {
              setIdleAsk(null);
              aura.current?.play('happy', 2000);
            }}
          />
        </m.div>
      ) : external ? (
        <m.div variants={section}>
          <ExternalRunning
            running={external}
            clock={clock(externalElapsed)}
            onFinished={() => {
              setExternal(null);
              aura.current?.play('happy', 2000);
            }}
          />
        </m.div>
      ) : manualOpen ? (
        <m.div variants={section}>
          <ManualForm
            onCancel={() => setManualOpen(false)}
            onSaved={() => {
              setManualOpen(false);
              aura.current?.play('happy', 2000);
            }}
          />
        </m.div>
      ) : startingKind ? (
        <m.div variants={section}>
          <ExternalStart
            key={startingKind}
            kind={startingKind}
            onCancel={() => setStartingKind(null)}
            onStarted={(running) => {
              setStartingKind(null);
              setExternal(running);
            }}
          />
        </m.div>
      ) : (
        <>
          <m.section
            variants={section}
            className="surface-edge grid h-24 place-items-center overflow-hidden rounded-2xl border border-white/6 bg-raised px-4 text-center"
          >
            <AnimatePresence initial={false}>
              <m.div
                key={nowKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={base}
                className="flex w-full flex-col items-center [grid-area:1/1]"
              >
                {paused ? (
                  <p className="text-ink-3">Captura en pausa</p>
                ) : activity?.state === 'active' && activity.process_name ? (
                  <>
                    {/* Cliente y proceso que detecta el backend; si no, el título de la ventana. */}
                    <p className="flex w-full items-center justify-center gap-1.5 font-medium">
                      {detected?.process_color && (
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: detected.process_color }}
                        />
                      )}
                      <span className="truncate">
                        {detected?.client_name
                          ? [detected.client_name, detected.process_name]
                              .filter(Boolean)
                              .join(' · ')
                          : (activity.tab_title ?? activity.window_title)}
                      </span>
                    </p>
                    <p className="mt-1 w-full truncate text-ink-3 text-xs">
                      {activity.process_name}
                      {detected?.client_name
                        ? ` · ${activity.tab_title ?? activity.window_title ?? ''}`
                        : host(activity.url) && ` · ${host(activity.url)}`}
                      {!detected?.client_name && (
                        <span className="text-amber-300/80"> · Sin clasificar</span>
                      )}
                    </p>
                    <Ticker value={clock(elapsed)} className="mt-2 text-accent text-lg" />
                  </>
                ) : (
                  <p className="text-ink-3">{absentLabel[activity?.state ?? 'active']}</p>
                )}
              </m.div>
            </AnimatePresence>
          </m.section>

          <m.p variants={section} className="mt-3 text-center text-ink-3 text-xs">
            Hoy{' '}
            <span className="font-semibold text-ink tabular-nums">
              {today ? hoursMinutes(today.total_seconds) : '—'}
            </span>
            {!!today?.unclassified_blocks && (
              <span className="text-amber-300/80">
                {' '}
                · {today.unclassified_blocks} sin clasificar
              </span>
            )}
          </m.p>

          {/* Reunión, Llamada y Visita de autoridad (D2.7): eligen cliente y pausan la captura. */}
          <m.fieldset
            variants={section}
            aria-label="Actividades fuera de la computadora"
            className="m-0 mt-3 grid grid-cols-3 gap-2 border-0 p-0"
            onMouseEnter={() => setListening(true)}
            onMouseLeave={() => setListening(false)}
          >
            <ActionButton
              icon={Users}
              label={externalLabel.meeting}
              onClick={() => setStartingKind('meeting')}
            />
            <ActionButton
              icon={Phone}
              label={externalLabel.call}
              onClick={() => setStartingKind('call')}
            />
            <ActionButton
              icon={Landmark}
              label={externalLabel.authority}
              onClick={() => setStartingKind('authority')}
            />
          </m.fieldset>

          {/* Actividad manual (D2.9) y la revisión del día en la web (D2.8). */}
          <m.footer
            variants={section}
            className="mt-3 flex justify-between border-white/6 border-t pt-3 text-xs"
          >
            <LinkButton icon={Plus} label="Actividad manual" onClick={() => setManualOpen(true)} />
            <LinkButton icon={ArrowUpRight} label="Ver mi día" iconAfter onClick={openDay} />
          </m.footer>
        </>
      )}
    </m.main>
  );
}

// Posiciones del reloj HH:MM:SS: cada una anima solo cuando cambia su dígito.
const CLOCK_SLOTS = ['h1', 'h2', 'c1', 'm1', 'm2', 'c2', 's1', 's2'];

/** Cronómetro: cada dígito que cambia sube con un fundido corto; el ancho no se mueve. */
function Ticker({ value, className = '' }: { value: string; className?: string }) {
  // Con 100 h o más el reloj tiene un dígito más: esa posición extra va al principio.
  const extra = Math.max(0, value.length - CLOCK_SLOTS.length);
  const slots = [...Array.from({ length: extra }, (_, n) => `x${n}`), ...CLOCK_SLOTS];
  return (
    <span
      role="timer"
      aria-label={value}
      className={`inline-flex font-mono tabular-nums leading-none ${className}`}
    >
      {value.split('').map((ch, i) => (
        <span
          key={slots[i]}
          aria-hidden
          className="relative inline-block h-[1.15em] w-[1ch] overflow-hidden"
        >
          <AnimatePresence initial={false}>
            <m.span
              key={ch}
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '-100%', opacity: 0 }}
              transition={fast}
              className="absolute inset-0 text-center"
            >
              {ch}
            </m.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

// Pausa y reproducir como en el botón del menú del Portfolio: cada línea es un trazo largo
// del que solo se ve un tramo. Al cambiar, el tramo visible se desliza por el trazo, da un
// pequeño bucle y termina en la otra forma:
//   A: la barra izquierda baja, se enrosca abajo y sube como los dos lados del triángulo.
//   B: la barra derecha sube, se curva por arriba y baja como el lado vertical del triángulo.
const STROKE_A = 'M9 6 L9 18 C9 21 6 21.5 5.5 20 C5 18.8 6.5 18.5 8 18.5 L18.5 12 L8 5.5';
const STROKE_B = 'M15 18 L15 6 C15 2.5 11 2 9.5 3 C8.6 3.6 8 4.5 8 5.5 L8 18.5';
// Longitudes de los trazos y de cada tramo visible (unidades del viewBox). Si cambian los
// trazos, volver a medir con `getTotalLength()`.
const LENGTH_A = 45.83;
const LENGTH_B = 35.61;
const BAR = 12;
const TRIANGLE_SIDES = 24.7;
const TRIANGLE_EDGE = 13;

/** Tramo visible de `length` al principio o al final de un trazo de `total`, de 0 a 1. */
const atStart = (length: number, total: number) => ({ pathLength: length / total, pathOffset: 0 });
const atEnd = (length: number, total: number) => ({
  pathLength: length / total,
  pathOffset: 1 - length / total,
});

// Ritmo parejo de ida y vuelta: el tramo viaja, no salta.
const MORPH = { duration: 0.6, ease: [0.65, 0, 0.35, 1] } as const;

/** Ícono de pausa (grabando) o reproducir (en pausa) que se transforma al cambiar. */
function PlayPauseIcon({ paused }: { paused: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="overflow-visible"
      aria-hidden
    >
      <m.path
        d={STROKE_A}
        initial={false}
        animate={paused ? atEnd(TRIANGLE_SIDES, LENGTH_A) : atStart(BAR, LENGTH_A)}
        transition={MORPH}
      />
      <m.path
        d={STROKE_B}
        initial={false}
        animate={paused ? atEnd(TRIANGLE_EDGE, LENGTH_B) : atStart(BAR, LENGTH_B)}
        transition={MORPH}
      />
    </svg>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
}) {
  return (
    <m.button
      onMouseDown={noFocusOnClick}
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      className="surface-edge flex h-16 flex-col items-center justify-start gap-1.5 rounded-2xl border border-white/6 bg-raised px-2 pt-3 text-xs leading-tight transition-colors hover:bg-raised-hover focus-visible:outline-2 focus-visible:outline-accent"
    >
      <Icon size={16} strokeWidth={1.75} className="text-ink-2" />
      {label}
    </m.button>
  );
}

function LinkButton({
  icon: Icon,
  label,
  iconAfter = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  iconAfter?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onMouseDown={noFocusOnClick}
      type="button"
      onClick={onClick}
      className="-mx-2 -my-1 flex items-center gap-1 rounded-full px-2 py-1 text-ink-2 transition hover:bg-white/5 hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-accent"
    >
      {!iconAfter && <Icon size={14} strokeWidth={1.75} />}
      {label}
      {iconAfter && <Icon size={14} strokeWidth={1.75} />}
    </button>
  );
}
