// Primeros pasos (/bienvenida): qué hace TimeTracker, con una captura por paso. Termina en el login.
// Se avanza con el botón, los puntos o las flechas del teclado.
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import agent from '../assets/onboarding/agente.webp';
import settings from '../assets/onboarding/ajustes.webp';
import privacy from '../assets/onboarding/aviso.webp';
import catalog from '../assets/onboarding/catalogo.webp';
import conti from '../assets/onboarding/conti.webp';
import paused from '../assets/onboarding/pausa.webp';
import reports from '../assets/onboarding/reportes.webp';
import review from '../assets/onboarding/revision.webp';
import users from '../assets/onboarding/usuarios.webp';
import AuraIntro from '../components/aura/AuraIntro';
import Button from '../components/ui/Button';
import { cx } from '../components/ui/cx';
import { base, ease } from '../components/ui/motion';
import { markWelcomeSeen, welcomeSeen } from '../lib/welcome';

const STEPS: { image: string; title: string; text: string; className?: string }[] = [
  {
    image: agent,
    title: 'Tu tiempo se registra solo',
    text: 'Mientras trabajas, TimeTracker anota el programa, el archivo o la página que usas y reconoce de qué cliente es.',
  },
  {
    image: paused,
    title: 'Tú lo enciendes',
    text: 'Vive junto al reloj y empieza en pausa. Enciéndelo al comenzar, y registra reuniones o llamadas con un botón.',
  },
  {
    image: review,
    title: 'Revisa y confirma tu día',
    text: 'Tu actividad se agrupa por cliente y proceso. Corrige lo que haga falta y confirma: nada cuenta sin tu visto bueno.',
  },
  {
    image: reports,
    title: 'Entiende en qué se va el tiempo',
    text: 'Los reportes suman las horas confirmadas por cliente y actividad, para repartir mejor el trabajo.',
  },
  {
    image: catalog,
    title: 'Tus clientes, reconocidos',
    text: 'El catálogo guarda las carpetas, los alias y las empresas de Aspel de cada cliente. Con eso se clasifica tu actividad.',
  },
  {
    image: users,
    title: 'Usuarios y tarifas',
    text: 'Administración da de alta al equipo y define el costo por hora y la tarifa de cada cliente. Solo ella lo ve.',
  },
  {
    image: settings,
    title: 'A la medida del despacho',
    text: 'Administración elige el horario de captura, el tiempo de inactividad y cuánto se conserva el detalle.',
  },
  {
    image: conti,
    title: 'Conti, tu asistente',
    text: 'Sugiere el cliente de lo que quedó sin clasificar y responde preguntas sobre tu tiempo. Es opcional: administración conecta la IA que prefiera.',
  },
  {
    image: privacy,
    // Es un recuadro de texto: a todo lo ancho se vería más grande que el resto.
    className: 'w-xl',
    title: 'Tu información, protegida',
    text: 'Sin capturas de pantalla, sin registrar teclas y sin leer tus archivos o mensajes. Nada se registra hasta que aceptas el aviso.',
  },
];

export default function Welcome() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  // Solo la primera vez, y no si se pidió reducir el movimiento.
  const reduceMotion = useReducedMotion();
  const [introPending, setIntro] = useState(() => !welcomeSeen());
  const intro = introPending && !reduceMotion;
  const endIntro = useCallback(() => setIntro(false), []);
  const last = step === STEPS.length - 1;
  const { image, title, text, className } = STEPS[step];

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
    navigate('/login', { replace: true });
  }

  return (
    <main className="min-h-screen overflow-hidden bg-page text-ink">
      <AnimatePresence>{intro && <AuraIntro onDone={endIntro} />}</AnimatePresence>
      {/* Entra cuando Conti ya va subiendo. */}
      <m.div
        inert={intro}
        initial={false}
        animate={intro ? { opacity: 0, y: 24 } : { opacity: 1, y: 0 }}
        transition={intro ? { duration: 0 } : { duration: 0.6, delay: 0.45, ease }}
        className="flex min-h-screen flex-col items-center justify-center gap-5 p-6"
      >
        {/* Las capturas ocupan la misma celda y se cruzan: nada salta al cambiar de paso. */}
        <div className="grid h-[min(48vh,460px)] w-full max-w-3xl place-items-center">
          <AnimatePresence initial={false}>
            <m.img
              key={image}
              src={image}
              alt=""
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={base}
              className={cx('max-h-[min(48vh,460px)] max-w-full [grid-area:1/1]', className)}
            />
          </AnimatePresence>
        </div>

        <nav aria-label="Pasos" className="flex">
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              type="button"
              aria-label={s.title}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => setStep(i)}
              className="group grid h-6 place-items-center px-1"
            >
              <span
                className={cx(
                  'block h-1.5 rounded-full transition-all',
                  i === step ? 'w-5 bg-accent' : 'w-1.5 bg-line-strong group-hover:bg-ink-3',
                )}
              />
            </button>
          ))}
        </nav>

        <div aria-live="polite" className="h-24 max-w-md text-center">
          <h1 className="font-medium text-xl">{title}</h1>
          <p className="mt-2 text-ink-2 text-sm leading-relaxed">{text}</p>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Button
            variant="primary"
            onClick={last ? finish : () => setStep(step + 1)}
            className="h-10 w-44"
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
