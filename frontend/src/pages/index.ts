// Secciones del frontend: la ruta, el nombre en el menú y la página que se muestra.
import Catalog from './Catalog';
import DailyReview from './DailyReview';
import LearnedRules from './LearnedRules';
import Reports from './Reports';
import Settings from './Settings';

export const pages = [
  { path: '/revision', label: 'Revisión diaria', Page: DailyReview },
  { path: '/reportes', label: 'Reportes', Page: Reports },
  { path: '/catalogo', label: 'Catálogo', Page: Catalog },
  { path: '/reglas', label: 'Reglas aprendidas', Page: LearnedRules },
  { path: '/ajustes', label: 'Ajustes', Page: Settings },
];
