import { Navigate, type RouteObject, redirect } from 'react-router';
import App from './App';
import { canSee, getSession } from './auth/session';
import { isDesktop } from './desktop/bridge';
import { pages } from './pages';
import AgentAccess from './pages/AgentAccess';
import DesktopSignIn from './pages/DesktopSignIn';
import Login from './pages/Login';

export const routes: RouteObject[] = [
  // Con sesión, /login lleva al inicio; sin sesión, todo lo demás lleva a /login.
  {
    path: '/login',
    Component: () => (isDesktop() ? <DesktopSignIn /> : <Login />),
    loader: () => (getSession() ? redirect('/') : null),
  },
  // "Ver mi día" de los agentes anteriores a la ventana Dashboard: entra con la sesión del agente, haya o no sesión aquí.
  { path: '/acceso', element: <AgentAccess /> },
  {
    path: '/',
    element: <App />,
    loader: () => (getSession() ? null : redirect('/login')),
    children: [
      { index: true, element: <Navigate to={pages[0].path} replace /> },
      // Una sección restringida a ciertos roles lleva al inicio a quien no la puede ver.
      ...pages.map(({ path, Page, roles }) => ({
        path,
        element: <Page />,
        loader: () => (canSee(roles, getSession()?.user ?? null) ? null : redirect('/')),
      })),
    ],
  },
];
