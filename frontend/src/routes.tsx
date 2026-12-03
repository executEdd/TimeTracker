import { Navigate, type RouteObject, redirect } from 'react-router';
import App from './App';
import { getSession } from './auth/session';
import { pages } from './pages';
import Login from './pages/Login';

export const routes: RouteObject[] = [
  // Con sesión, /login lleva al inicio; sin sesión, todo lo demás lleva a /login.
  { path: '/login', element: <Login />, loader: () => (getSession() ? redirect('/') : null) },
  {
    path: '/',
    element: <App />,
    loader: () => (getSession() ? null : redirect('/login')),
    children: [
      { index: true, element: <Navigate to={pages[0].path} replace /> },
      ...pages.map(({ path, Page }) => ({ path, element: <Page /> })),
    ],
  },
];
