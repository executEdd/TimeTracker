import { NavLink, Outlet } from 'react-router';
import { canSee, getSession } from './auth/session';
import { pages } from './pages';

export default function App() {
  const user = getSession()?.user ?? null;
  const menu = pages.filter(({ roles }) => canSee(roles, user));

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
      </nav>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}
