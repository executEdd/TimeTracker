import { Navigate, type RouteObject } from 'react-router';
import App from './App';
import { pages } from './pages';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Navigate to={pages[0].path} replace /> },
      ...pages.map(({ path, Page }) => ({ path, element: <Page /> })),
    ],
  },
];
