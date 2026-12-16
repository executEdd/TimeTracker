// Primeros pasos (/bienvenida): qué hace TimeTracker, en cuatro pasos con una escena en vivo cada
// uno. Termina en el login. Una sola Conti acompaña todo, sin cortes: la primera vez se presenta
// grande al centro; luego se desliza a su lugar en cada paso, siempre mirando hacia la escena,
// cambia de cara transformándose (piensa, se alegra, cierra los ojos) y al final vuela al login.
// La escena y el texto de cada paso se funden con los del siguiente. Se avanza con el botón, la
// barra de pasos o las flechas del teclado.
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { type ComponentType, type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Aura, { type AuraState } from '../components/aura/Aura';
import Button from '../components/ui/Button';
import { cx } from '../components/ui/cx';
import { base, CONTI_LAYOUT, fast, flight } from '../components/ui/motion';
import {
  ClientScene,
  CONFIRMED_AT,
  ConfirmScene,
  PrivacyScene,
  RecordScene,
} from '../components/welcome/scenes';
import { markWelcomeSeen, welcomeSeen } from '../lib/welcome';

interface Step {
  title: string;
  text: string;
  /** Color del paso en la barra: el de un proceso de la demo; el último, el dorado de Conti. */
  color: string;
  /** Lugar de Conti en el escenario (px), hacia dónde mira y gira, y si cierra los ojos. */
  conti: {
    x: number;
    y: number;
    size: number;
    look: [number, number];
    turn: number;
    eyes?: 'closed';
  };
  /** Las caras de Conti a lo largo del paso: [ms desde que empieza, estado]. */
  beats: [number, AuraState][];
  /** Caja de la escena en el escenario (px); baja hasta el piso del escenario. */
  scene: { x: number; y: number; w: number };
  Scene: ComponentType;
}

// Escenario de 760 × 360 px. Conti va a un lado de la escena (o arriba, en el último paso) y gira
// un poco hacia ella.
const STEPS: Step[] = [
  {
    title: 'Tu tiempo se registra solo',
    text: 'Mientras trabajas, Conti anota el programa, el archivo o la página que tienes al frente. Tú sigues en lo tuyo.',
    color: '#2563eb',
    conti: { x: 494, y: 90, size: 180, look: [-0.8, 0.15], turn: -6 },
    beats: [[0, 'listen']],
    scene: { x: 86, y: 0, w: 360 },
    Scene: RecordScene,
  },
  {
    title: 'Reconoce de qué cliente es',
    text: 'Por la carpeta, el encabezado de Aspel o un alias como palabra completa: «BS» en Prenomina_BS sí cuenta; en OBSERVACIONES, no.',
    color: '#16a34a',
    conti: { x: 70, y: 110, size: 140, look: [0.8, 0.1], turn: 6 },
    beats: [
      [0, 'think'],
      [1300, 'idle'],
      [2300, 'think'],
      [3200, 'idle'],
    ],
    scene: { x: 250, y: 0, w: 440 },
    Scene: ClientScene,
  },
  {
    title: 'Tú confirmas tu día',
    text: 'Tu actividad se agrupa por cliente y proceso. Corrige lo que haga falta y confirma: nada cuenta sin tu visto bueno.',
    color: '#dc2626',
    conti: { x: 553, y: 105, size: 150, look: [-0.8, 0.2], turn: -6 },
    beats: [
      [0, 'idle'],
      [CONFIRMED_AT * 1000, 'happy'],
      [CONFIRMED_AT * 1000 + 1800, 'idle'],
    ],
    scene: { x: 57, y: 0, w: 460 },
    Scene: ConfirmScene,
  },
  {
    title: 'Lo que ve, y lo que nunca ve',
    text: 'Solo el programa, el título, la ruta y la página. Nada se registra hasta que aceptas el aviso de privacidad.',
    color: '#e2c88f',
    conti: { x: 332, y: 0, size: 96, look: [0, 0.6], turn: 0, eyes: 'closed' },
    beats: [[0, 'idle']],
    scene: { x: 70, y: 112, w: 620 },
    Scene: PrivacyScene,
  },
];

// Presentación (solo la primera vez): Conti pasa por sus estados, grande al centro.
const INTRO: [AuraState, number][] = [
  ['hello', 0],
  ['listen', 1100],
  ['think', 1900],
  ['happy', 2800],
];
const INTRO_MS = 3900;
const INTRO_SIZE = 260;

export default function Welcome() {
  const navigate = useNavigate();
  // Si llega desde el login, es la misma Conti que vuela hasta aquí: no vuelve a aparecer.
  const fromLogin = (useLocation().state as { conti?: boolean } | null)?.conti === true;
  const [step, setStep] = useState(0);
  // Solo la primera vez, y no si se pidió reducir el movimiento.
  const reduceMotion = useReducedMotion();
  const [introPending, setIntro] = useState(() => !welcomeSeen());
  const intro = introPending && !reduceMotion;
  const endIntro = useCallback(() => setIntro(false), []);
  const [face, setFace] = useState<AuraState>('hello');
  const last = step === STEPS.length - 1;
  const current = STEPS[step];

  // Presentación: un clic o una tecla la saltan.
  useEffect(() => {
    if (!intro) return;
    const timers = INTRO.map(([state, ms]) => setTimeout(() => setFace(state), ms));
    timers.push(setTimeout(endIntro, INTRO_MS));
    window.addEventListener('keydown', endIntro);
    window.addEventListener('pointerdown', endIntro);
    return () => {
      for (const timer of timers) clearTimeout(timer);
      window.removeEventListener('keydown', endIntro);
      window.removeEventListener('pointerdown', endIntro);
    };
  }, [intro, endIntro]);

  // Las caras de Conti a lo largo de cada paso.
  useEffect(() => {
    if (intro) return;
    const timers = current.beats.map(([ms, state]) => setTimeout(() => setFace(state), ms));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [intro, current]);

  useEffect(() => {
    if (intro) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [intro]);

  function finish() {
    markWelcomeSeen();
    // Conti vuela al login (ver CONTI_LAYOUT).
    navigate('/login', { replace: true, state: { conti: true } });
  }

  // Durante la presentación, al centro de la ventana; después, en su lugar del paso. Al cambiar,
  // Motion la desliza de un lugar a otro (layout) y, si se cambia a medio camino, sigue desde
  // donde va.
  const spot: CSSProperties = intro
    ? {
        position: 'fixed',
        left: `calc(50% - ${INTRO_SIZE / 2}px)`,
        top: `calc(50% - ${INTRO_SIZE / 2}px)`,
        width: INTRO_SIZE,
      }
    : {
        position: 'absolute',
        left: current.conti.x,
        top: current.conti.y,
        width: current.conti.size,
      };
  const { scene } = current;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 overflow-hidden bg-page p-6 text-ink short:gap-3 short:p-3">
      <div className="relative h-90 w-190 max-w-full shrink-0">
        <m.div
          layout
          layoutId={CONTI_LAYOUT}
          transition={{ layout: flight }}
          style={spot}
          className="z-10 grid"
        >
          <Aura
            state={face}
            size="100%"
            shadow
            follow
            look={intro ? null : current.conti.look}
            eyes={intro ? null : current.conti.eyes}
            turn={intro ? 0 : current.conti.turn}
            noAppear={fromLogin}
          />
        </m.div>

        {/* La escena del paso: la anterior se desvanece mientras la nueva se arma. */}
        {!intro && (
          <AnimatePresence>
            <m.div
              key={step}
              aria-hidden
              className={cx('absolute bottom-0 flex', scene.y ? 'items-start' : 'items-center')}
              style={{ left: scene.x, top: scene.y, width: scene.w }}
              initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.98, filter: 'blur(6px)', transition: fast }}
              transition={{ ...base, delay: 0.15 }}
            >
              <current.Scene />
            </m.div>
          </AnimatePresence>
        )}
      </div>

      {/* Entra cuando Conti ya va hacia su lugar. */}
      <m.div
        inert={intro}
        initial={false}
        animate={intro ? { opacity: 0, y: 16 } : { opacity: 1, y: 0 }}
        transition={intro ? { duration: 0 } : { ...base, delay: 0.35 }}
        className="flex flex-col items-center gap-5 short:gap-3"
      >
        <nav aria-label="Pasos" className="flex w-60 gap-1.5">
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              type="button"
              aria-label={s.title}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => setStep(i)}
              className="group grid h-6 flex-1 items-center"
            >
              <span className="relative block h-1.5 overflow-hidden rounded-full bg-line-strong transition-colors group-hover:bg-ink-3/50">
                <m.span
                  className="absolute inset-0 origin-left rounded-full"
                  style={{ backgroundColor: s.color }}
                  initial={false}
                  animate={{ scaleX: i <= step ? 1 : 0 }}
                  transition={base}
                />
              </span>
            </button>
          ))}
        </nav>

        <div aria-live="polite" className="grid h-28 w-full max-w-md text-center">
          <AnimatePresence initial={false}>
            <m.div
              key={step}
              className="[grid-area:1/1]"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: fast }}
              transition={{ ...base, delay: 0.1 }}
            >
              <h1 className="font-semibold text-2xl tracking-[-0.02em]">{current.title}</h1>
              <p className="mt-2 text-pretty text-ink-2 text-sm leading-relaxed">{current.text}</p>
            </m.div>
          </AnimatePresence>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={last ? finish : () => setStep(step + 1)}
            className="w-44"
          >
            {last ? 'Iniciar sesión' : 'Siguiente'}
          </Button>
          <Button variant="ghost" size="sm" onClick={finish} className={cx(last && 'invisible')}>
            Omitir
          </Button>
        </div>
      </m.div>
    </main>
  );
}
