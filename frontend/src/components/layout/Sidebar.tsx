// Menú lateral fijo: Aura y el nombre, las secciones que el rol puede ver (la activa sobre la
// superficie elevada con un filo dorado) y, abajo, quién entró (lleva a su
// perfil) y Salir.
import { LogOut } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router';
import { ROLE_LABELS } from '../../auth/roles';
import { canSee, clearSession, getSession } from '../../auth/session';
import { isDesktop } from '../../desktop/bridge';
import { useAvatar } from '../../lib/avatar';
import { pages } from '../../pages';
import Aura from '../aura/Aura';
import Avatar from '../ui/Avatar';
import { cx } from '../ui/cx';
import IconButton from '../ui/IconButton';
import TelegramLink from './TelegramLink';

export const SIDEBAR_WIDTH = 'w-58';

export default function Sidebar() {
  const navigate = useNavigate();
  const user = getSession()?.user ?? null;
  const avatar = useAvatar();
  const menu = pages.filter(({ roles }) => canSee(roles, user));

  function logout() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <aside
      className={cx(
        'fixed inset-y-0 left-0 z-10 flex flex-col border-line border-r bg-sidebar px-3 py-4',
        SIDEBAR_WIDTH,
      )}
    >
      <div className="flex h-10 items-center gap-2 px-1">
        <Aura size={40} />
        <span className="font-medium text-base">TimeTracker</span>
      </div>

      <nav className="mt-6 flex flex-col gap-0.5">
        {menu.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              cx(
                'relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors',
                isActive ? 'bg-raised text-ink' : 'text-ink-2 hover:bg-raised/60 hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden
                    className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent"
                  />
                )}
                <Icon
                  size={18}
                  strokeWidth={1.5}
                  className={isActive ? 'text-ink' : 'text-ink-3'}
                />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-3 border-line border-t px-1 pt-4">
        <NavLink
          to="/perfil"
          title="Mi perfil"
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg"
        >
          <Avatar name={user?.name ?? ''} image={avatar} className="size-8 text-xs" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{user?.name}</span>
            <span className="block truncate text-ink-3 text-xs transition-colors group-hover:text-ink">
              {user ? ROLE_LABELS[user.role] : ''}
            </span>
          </span>
        </NavLink>
        <TelegramLink />
        {/* En el agente, la sesión se cierra desde la bandeja: también detiene el envío. */}
        {!isDesktop() && <IconButton icon={LogOut} label="Salir" onClick={logout} />}
      </div>
    </aside>
  );
}
