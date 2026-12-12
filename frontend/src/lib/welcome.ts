// Si en este equipo ya se vieron los primeros pasos (/bienvenida).
const KEY = 'timetracker.welcome';

export const welcomeSeen = () =>
  typeof localStorage !== 'undefined' && localStorage.getItem(KEY) !== null;

export const markWelcomeSeen = () => localStorage.setItem(KEY, '1');

// El paso "Conecta tu IA", una vez por administrador en este equipo.
const aiKey = (userId: string) => `timetracker.ai-welcome.${userId}`;

export const aiWelcomeSeen = (userId: string) => localStorage.getItem(aiKey(userId)) !== null;

export const markAiWelcomeSeen = (userId: string) => localStorage.setItem(aiKey(userId), '1');
