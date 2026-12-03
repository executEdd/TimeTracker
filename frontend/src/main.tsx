import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { mockLogin } from './api/mock';
import { getSession, setSession } from './auth/session';
import { routes } from './routes';
import './index.css';

// En la simulación se entra directo: como VITE_MOCK_USER si está definido; si no, como admin.
if (import.meta.env.VITE_MOCK === '1') {
  const mockUser = import.meta.env.VITE_MOCK_USER;
  const session = mockUser || !getSession() ? mockLogin(mockUser ?? 'admin') : null;
  if (session) setSession(session);
}

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root en index.html');

const router = createBrowserRouter(routes);

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
