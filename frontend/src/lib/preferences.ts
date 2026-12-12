// Gustos de cada usuario en este equipo: color de acento, animaciones y la burbuja de Conti. Solo
// cambian cómo se ve la web; nada de lo que se registra ni de lo que ven los demás.
import { getSession } from '../auth/session';
import { createStore } from './store';

export const ACCENTS = [
  { name: 'Dorado', color: '#e2c88f' },
  { name: 'Azul', color: '#8fb8e2' },
  { name: 'Verde', color: '#8fd0a8' },
  { name: 'Lila', color: '#b9a4e6' },
  { name: 'Coral', color: '#e8a08f' },
] as const;

export interface Preferences {
  accent: string;
  reduceMotion: boolean;
  showConti: boolean;
}

export const DEFAULTS: Preferences = {
  accent: ACCENTS[0].color,
  reduceMotion: false,
  showConti: true,
};

const store = createStore(DEFAULTS);
export const usePreferences = store.use;

const keyOf = () => `timetracker.preferences.${getSession()?.user.id}`;

function apply(preferences: Preferences) {
  document.documentElement.style.setProperty('--color-accent', preferences.accent);
  store.set(preferences);
}

/** Las de quien entró. Un valor guardado que ya no existe toma el de fábrica. */
export function loadPreferences() {
  let saved: Partial<Preferences> = {};
  try {
    saved = JSON.parse(localStorage.getItem(keyOf()) ?? '{}') ?? {};
  } catch {
    // Dañado: las de fábrica.
  }
  const known = ACCENTS.some(({ color }) => color === saved.accent);
  apply({ ...DEFAULTS, ...saved, accent: known ? (saved.accent as string) : DEFAULTS.accent });
}

export function changePreferences(patch: Partial<Preferences>) {
  const next = { ...store.get(), ...patch };
  localStorage.setItem(keyOf(), JSON.stringify(next));
  apply(next);
}
