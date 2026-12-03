import { NavLink, Outlet } from 'react-router';
import { pages } from './pages';

export default function App() {
  return (
    <div className="min-h-screen">
      <nav className="flex gap-4 border-b px-6 py-3">
        {pages.map(({ path, label }) => (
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
