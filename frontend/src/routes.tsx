import { Navigate, type RouteObject, redirect } from 'react-router';
import App from './App';
import { canSee, getSession } from './auth/session';
import { isDesktop } from './desktop/bridge';
import { desktopStatus } from './desktop/connect';
import { welcomeSeen } from './lib/welcome';
import { pages } from './pages';
import AgentAccess from './pages/AgentAccess';
import DesktopOffline from './pages/DesktopOffline';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Welcome from './pages/Welcome';

/** Dentro del agente, con sesión iniciada pero sin respuesta del servidor. */
const offline = () => isDesktop() && desktopStatus() === 'offline';

export const routes: RouteObject[] = [
  // Primeros pasos: lo primero que se ve sin sesión; después queda en un enlace del login.
  { path: '/bienvenida', element: <Welcome /> },
  // Con sesión, /login lleva al inicio; sin sesión, todo lo demás lleva a /login.
  {
    path: '/login',
    Component: () => (offline() ? <DesktopOffline /> : <Login />),
    loader: () => (getSession() ? redirect('/') : null),
  },
  // "Ver mi día" de los agentes anteriores a la ventana Dashboard: entra con la sesión del agente, haya o no sesión aquí.
  { path: '/acceso', element: <AgentAccess /> },
  {
    path: '/',
    element: <App />,
    loader: () =>
      getSession() ? null : redirect(offline() || welcomeSeen() ? '/login' : '/bienvenida'),
    children: [
      { index: true, element: <Navigate to={pages[0].path} replace /> },
      { path: 'perfil', element: <Profile /> },
      // Una sección restringida a ciertos roles lleva al inicio a quien no la puede ver.
      ...pages.map(({ path, Page, roles }) => ({
        path,
        element: <Page />,
        loader: () => (canSee(roles, getSession()?.user ?? null) ? null : redirect('/')),
      })),
    ],
  },
];
