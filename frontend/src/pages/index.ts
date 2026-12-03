// Secciones del frontend: la ruta, el nombre en el menú, la página que se muestra y, si aplica,
// los roles que la ven en el menú, y su ícono en la burbuja del menú.
import {
  ChartColumn,
  ClipboardCheck,
  FolderOpen,
  type LucideIcon,
  SlidersHorizontal,
  Users as UsersIcon,
} from 'lucide-react';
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
  icon: LucideIcon;
  Page: ComponentType;
  roles?: readonly Role[];
}

export const pages: Section[] = [
  { path: '/revision', label: 'Revisión diaria', icon: ClipboardCheck, Page: DailyReview },
  { path: '/reportes', label: 'Reportes', icon: ChartColumn, Page: Reports },
  { path: '/catalogo', label: 'Catálogo', icon: FolderOpen, Page: Catalog },
  {
    path: '/usuarios',
    label: 'Usuarios y tarifas',
    icon: UsersIcon,
    Page: Users,
    roles: ['ADMIN', 'SUPERUSER'],
  },
  { path: '/ajustes', label: 'Ajustes', icon: SlidersHorizontal, Page: Settings },
];
