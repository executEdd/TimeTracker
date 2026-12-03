import { NavLink, Outlet, useNavigate } from 'react-router';
import { canSee, clearSession, getSession } from './auth/session';
import { pages } from './pages';

export default function App() {
  const navigate = useNavigate();
  const user = getSession()?.user ?? null;
  const menu = pages.filter(({ roles }) => canSee(roles, user));

  function logout() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen">
      <nav className="flex gap-4 border-b px-6 py-3">
        {menu.map(({ path, label }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => (isActive ? 'font-semibold' : 'text-gray-500')}
          >
            {label}
          </NavLink>
        ))}
        <span className="ml-auto text-sm text-gray-500">{user?.name}</span>
        <button type="button" onClick={logout} className="text-sm text-gray-500 hover:underline">
          Salir
        </button>
      </nav>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}
