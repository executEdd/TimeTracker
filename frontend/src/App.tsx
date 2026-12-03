// Armazón de la app: menú lateral de burbujas sobre vidrio y la sección activa en un panel.
// El menú queda contraído en solo íconos; al pasar el cursor o enfocarlo con el teclado se abre
// con los nombres, encima del contenido, y al salir vuelve a contraerse.
import { Clock, LogOut } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { canSee, clearSession, getSession } from './auth/session';
import { ROLE_LABELS } from './components/admin/UsersSection';
import GlassBackdrop from './components/GlassBackdrop';
import { pages } from './pages';

// Vidrio: desenfoque del fondo, un filo claro arriba y sombra suave. El blanco translúcido va aparte.
const GLASS =
  'border border-white/70 shadow-[0_8px_24px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl';

// Lo que solo se ve con el menú abierto: aparece con un fundido, sin mover las burbujas.
const LABEL =
  'whitespace-nowrap opacity-0 transition-opacity duration-200 group-has-[:focus-visible]/sidebar:opacity-100 group-hover/sidebar:opacity-100';

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export default function App() {
  const navigate = useNavigate();
  const user = getSession()?.user ?? null;
  const menu = pages.filter(({ roles }) => canSee(roles, user));

  function logout() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <div className="relative min-h-screen text-[#171717]">
      <GlassBackdrop />

      <aside
        className={`group/sidebar fixed inset-y-4 left-4 z-10 flex w-16 flex-col overflow-hidden rounded-[20px] bg-white/55 p-2 transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] has-[:focus-visible]:w-60 has-[:focus-visible]:bg-white/75 hover:w-60 hover:bg-white/75 ${GLASS}`}
      >
        <div className="flex h-12 items-center gap-3 px-1">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#171717] text-white">
            <Clock size={18} strokeWidth={1.5} />
          </span>
          <span className={`text-base font-semibold ${LABEL}`}>Time Tracker</span>
        </div>

        <nav className="mt-6 flex flex-col gap-1">
          {menu.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              title={label}
              className={({ isActive }) =>
                `group flex h-11 shrink-0 items-center gap-3 rounded-full p-1 pr-4 transition-colors duration-150 ${
                  isActive
                    ? 'bg-white/80 text-[#171717] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[#525252] hover:bg-white/50'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-150 ${
                      isActive
                        ? 'border-transparent bg-[#1d64c9] text-white'
                        : 'border-[#171717]/8 bg-white/90 text-[#525252] shadow-[0_1px_2px_rgba(15,23,42,0.06)] group-hover:text-[#171717]'
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.5} />
                  </span>
                  <span className={`text-sm ${LABEL} ${isActive ? 'font-medium' : ''}`}>
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-3 rounded-full p-1">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-[#171717]/8 bg-white/90 text-xs font-medium text-[#525252]">
            {user ? initials(user.name) : ''}
          </span>
          <span className={`min-w-0 flex-1 ${LABEL}`}>
            <span className="block truncate text-sm font-medium">{user?.name}</span>
            <span className="block truncate text-xs text-[#737373]">
              {user ? ROLE_LABELS[user.role] : ''}
            </span>
          </span>
          <button
            type="button"
            onClick={logout}
            title="Salir"
            aria-label="Salir"
            className={`grid size-9 shrink-0 place-items-center rounded-full text-[#737373] transition-[color,background-color,opacity] duration-150 hover:bg-white/60 hover:text-[#171717] ${LABEL}`}
          >
            <LogOut size={18} strokeWidth={1.5} />
          </button>
        </div>
      </aside>

      <main className="relative py-4 pr-4 pl-24">
        <div className={`min-h-[calc(100vh-32px)] rounded-[20px] p-6 md:p-8 ${GLASS} bg-white/70`}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
