// Mini panel del ícono en la bandeja (ventana `tray`).
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useRef, useState } from 'react';
import type { AuraCristalElement, AuraState } from '../aura/aura';
import { type ActivityNow, commands, events } from '../bindings';

// Datos falsos hasta D2.8 (resumen del día desde el backend).
const demo = {
  todaySeconds: 5 * 3600 + 12 * 60,
  unclassifiedBlocks: 3,
};

// Simulación hasta D2.5: se "sincroniza" cada 30 s para ver al personaje pensar y alegrarse.
const SYNC_EVERY_MS = 30_000;

// En el navegador (sin Tauri) no hay captura: se muestra un ejemplo para revisar el diseño.
const previewActivity: ActivityNow = {
  state: 'active',
  process_name: 'EXCEL.EXE',
  window_title: 'Prenomina_BS.xlsx - Excel',
  tab_title: null,
  url: null,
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
};

const pad = (n: number) => String(n).padStart(2, '0');

function clock(seconds: number) {
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function hoursMinutes(seconds: number) {
  return `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m`;
}

function usePaused() {
  const [paused, setPaused] = useState(false);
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
  const activity = useActivityNow();
  const elapsed = useElapsed(activity?.since_ms ?? Date.now());
  const aura = useRef<AuraCristalElement>(null);

  // Cuando cambia la ventana, el personaje "te cuenta" el cambio.
  // Cambia solo cuando empieza otra actividad (no por un indicador animado en el título).
  const windowKey = `${activity?.process_name}|${activity?.since_ms}`;
  const lastWindowKey = useRef(windowKey);
  useEffect(() => {
    if (lastWindowKey.current !== windowKey && activity?.process_name) {
      aura.current?.play('talk', 1500);
    }
    lastWindowKey.current = windowKey;
  }, [windowKey, activity?.process_name]);

  // Sin nadie frente a la computadora (inactivo o sesión bloqueada) no se registra nada.
  const away = activity?.state === 'idle' || activity?.state === 'locked';

  // Estado de fondo: grabando (los ojos siguen el cursor), dormido en pausa o sin nadie
  // (al volver despierta solo), o atento a los botones rápidos. Los momentos breves
  // (saludar, alegrarse) van con `play`. `alert` llega con el aviso de inactividad (D2.6).
  const state: AuraState =
    previewState ?? (paused || away ? 'sleep' : listening ? 'listen' : 'idle');

  // Saluda cada vez que se abre el recuadro, salvo en pausa: ahí sigue dormido.
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    aura.current?.play('hello', 2500);
    if (!isTauri()) return;
    const unlisten = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (focused && !pausedRef.current) aura.current?.play('hello', 2500);
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  // Simulación hasta D2.5: sincroniza (piensa y se alegra).
  useEffect(() => {
    if (paused || away) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const syncTimer = setInterval(() => {
      aura.current?.play('think', 1500);
      timers.push(setTimeout(() => aura.current?.play('happy', 1800), 1500));
    }, SYNC_EVERY_MS);
    return () => {
      clearInterval(syncTimer);
      for (const t of timers) clearTimeout(t);
    };
  }, [paused, away]);

  // Al reanudar despierta (transición de aura-cristal) y se alegra.
  const wasPaused = useRef(paused);
  useEffect(() => {
    if (wasPaused.current && !paused) aura.current?.play('happy', 2000);
    wasPaused.current = paused;
  }, [paused]);

  return (
    <main className="mx-auto flex h-[440px] w-[320px] select-none flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F1B2D] p-4 text-[#F6F2EA] text-sm">
      <header className="flex h-7 items-center gap-2 text-xs">
        <span className="flex-1 font-medium text-[#F6F2EA]/70">TimeTracker</span>
        {paused || away ? (
          <span className="text-[#F6F2EA]/50">
            {paused ? 'En pausa' : absentLabel[activity?.state ?? 'idle']}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-[#E2C88F]">
            <span className="size-1.5 animate-pulse rounded-full bg-[#E2C88F]" />
            Grabando
          </span>
        )}
        <button
          type="button"
          onClick={togglePause}
          className={`h-7 rounded-lg px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#E2C88F] ${
            paused
              ? 'bg-[#F6F2EA] font-medium text-[#0F1B2D] hover:bg-white'
              : 'bg-white/[0.06] text-[#F6F2EA]/70 hover:bg-white/10 hover:text-[#F6F2EA]'
          }`}
        >
          {paused ? 'Reanudar' : 'Pausar'}
        </button>
      </header>

      <div className="grid flex-1 place-items-center">
        <button
          type="button"
          aria-label="Agente de TimeTracker"
          onClick={() => aura.current?.play('happy', 2000)}
          className="rounded-full focus-visible:outline-2 focus-visible:outline-[#E2C88F]"
        >
          <aura-cristal ref={aura} state={state} size="144px" follow="" />
        </button>
      </div>

      <section className="flex h-[92px] flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.04] px-3 text-center">
        {paused ? (
          <p className="text-[#F6F2EA]/50">Captura en pausa</p>
        ) : activity?.state === 'active' && activity.process_name ? (
          <>
            {/* Cliente y proceso llegan con la clasificación del backend (D2.8). */}
            <p className="w-full truncate font-medium">
              {activity.tab_title ?? activity.window_title}
            </p>
            <p className="mt-0.5 w-full truncate text-[#F6F2EA]/50 text-xs">
              {activity.process_name}
              {host(activity.url) && ` · ${host(activity.url)}`}
              <span className="text-amber-300/90"> · Sin clasificar</span>
            </p>
            <p className="mt-2 font-mono text-[#E2C88F] text-lg tabular-nums leading-none">
              {clock(elapsed)}
            </p>
          </>
        ) : (
          <p className="text-[#F6F2EA]/50">{absentLabel[activity?.state ?? 'active']}</p>
        )}
      </section>

      <p className="mt-3 text-center text-[#F6F2EA]/50 text-xs">
        Hoy{' '}
        <span className="font-medium text-[#F6F2EA] tabular-nums">
          {hoursMinutes(demo.todaySeconds)}
        </span>
        {demo.unclassifiedBlocks > 0 && (
          <span className="text-amber-300/90"> · {demo.unclassifiedBlocks} sin clasificar</span>
        )}
      </p>

      {/* Reunión, Llamada y Visita de autoridad llegan en D2.7. */}
      <fieldset
        aria-label="Actividades fuera de la computadora"
        className="m-0 mt-3 grid grid-cols-3 gap-2 border-0 p-0"
        onMouseEnter={() => setListening(true)}
        onMouseLeave={() => setListening(false)}
      >
        <QuickButton>Reunión</QuickButton>
        <QuickButton>Llamada</QuickButton>
        <QuickButton>Visita de autoridad</QuickButton>
      </fieldset>

      {/* Actividad manual (D2.9) y el enlace a la web (D2.8), pendientes. */}
      <footer className="mt-4 flex justify-between border-white/[0.06] border-t pt-3 text-xs">
        <button type="button" className="text-[#F6F2EA]/70 transition-colors hover:text-[#F6F2EA]">
          + Actividad manual
        </button>
        <button type="button" className="text-[#F6F2EA]/70 transition-colors hover:text-[#F6F2EA]">
          Ver mi día en la web →
        </button>
      </footer>
    </main>
  );
}

function QuickButton({ children, onClick }: { children: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-11 rounded-lg border border-white/[0.08] bg-white/[0.05] px-2 text-xs leading-tight transition-[background-color,transform] hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-[#E2C88F] active:scale-[0.98]"
    >
      {children}
    </button>
  );
}
