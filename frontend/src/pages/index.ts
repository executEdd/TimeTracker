// Secciones del frontend: la ruta, el nombre en el menú, la página que se muestra y, si aplica,
// los roles que la ven en el menú.
import type { ComponentType } from 'react';
import type { Role } from '../auth/session';
import Catalog from './Catalog';
import DailyReview from './DailyReview';
import Reports from './Reports';
import Settings from './Settings';
import Users from './Users';

interface Section {
  path: string;
  label: string;
  Page: ComponentType;
  roles?: readonly Role[];
}

export const pages: Section[] = [
  { path: '/revision', label: 'Revisión diaria', Page: DailyReview },
  { path: '/reportes', label: 'Reportes', Page: Reports },
  { path: '/catalogo', label: 'Catálogo', Page: Catalog },
  { path: '/usuarios', label: 'Usuarios y tarifas', Page: Users, roles: ['ADMIN', 'SUPERUSER'] },
  { path: '/ajustes', label: 'Ajustes', Page: Settings },
];
