// Usuarios: alta, rol, activo y costo por hora. Uno no puede quitarse a sí mismo el rol ni el acceso.
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { NewUserInput, UserRow } from '../../api/provisional';
import { getSession, type Role } from '../../auth/session';

export const ROLE_LABELS: Record<Role, string> = {
  OPERATOR: 'Operador',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Administrador',
  SUPERUSER: 'Superusuario',
};

const ROLES = Object.keys(ROLE_LABELS) as Role[];
const EMPTY: NewUserInput = { name: '', email: '', role: 'OPERATOR', password: '' };

// El mensaje del backend si lo trae; si no, uno genérico.
export const messageOf = (error: unknown) =>
  (error as { message?: string } | undefined)?.message ?? 'No se pudo guardar el cambio';

export default function UsersSection() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<NewUserInput>(EMPTY);
  const myId = getSession()?.user.id;

  const load = useCallback(async () => {
    const { data, error } = await api.GET('/users');
    if (data) setUsers(data);
    else setError(messageOf(error));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run(call: Promise<{ error?: unknown }>) {
    setError(null);
    const { error } = await call;
    if (error) setError(messageOf(error));
    await load();
    return !error;
  }

  const patch = (id: string, body: { role?: Role; active?: boolean }) =>
    run(api.PATCH('/users/{id}', { params: { path: { id } }, body }));

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await run(api.POST('/users', { body: draft }))) setDraft(EMPTY);
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Usuarios</h2>
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!users && !error && <p className="text-sm text-gray-500">Cargando…</p>}
      {users && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-gray-500">
              <th className="py-2">Nombre</th>
              <th className="py-2">Correo</th>
              <th className="py-2">Rol</th>
              <th className="py-2">Activo</th>
              <th className="py-2 text-right">Costo por hora</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-b ${u.active ? '' : 'text-gray-400'}`}>
                <td className="py-2 font-medium">{u.name}</td>
                <td className="py-2">{u.email}</td>
                <td className="py-2">
                  <select
                    aria-label={`Rol de ${u.name}`}
                    value={u.role}
                    disabled={u.id === myId}
                    onChange={(e) => patch(u.id, { role: e.target.value as Role })}
                    className="rounded border bg-white px-2 py-1 disabled:opacity-60"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2">
                  <input
                    type="checkbox"
                    aria-label={`${u.name} activo`}
                    checked={u.active}
                    disabled={u.id === myId}
                    onChange={(e) => patch(u.id, { active: e.target.checked })}
                  />
                </td>
                <td className="py-2 text-right">
                  <CostInput
                    user={u}
                    onSave={(hourly_cost) =>
                      run(
                        api.PUT('/users/{id}/cost', {
                          params: { path: { id: u.id } },
                          body: { hourly_cost },
                        }),
                      )
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form onSubmit={create} className="flex flex-wrap items-end gap-2 text-sm">
        <Field label="Nombre">
          <input
            required
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <Field label="Correo">
          <input
            type="email"
            required
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <Field label="Rol">
          <select
            value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}
            className="rounded border bg-white px-2 py-1"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Contraseña inicial">
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={draft.password}
            onChange={(e) => setDraft({ ...draft, password: e.target.value })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-white">
          + Agregar usuario
        </button>
      </form>
    </section>
  );
}

// Costo en pesos; se guarda al salir del campo si cambió.
function CostInput({ user, onSave }: { user: UserRow; onSave: (cost: number) => void }) {
  const [value, setValue] = useState(user.hourly_cost?.toString() ?? '');
  useEffect(() => setValue(user.hourly_cost?.toString() ?? ''), [user.hourly_cost]);

  return (
    <label className="inline-flex items-center gap-1">
      <span className="text-gray-500">$</span>
      <input
        type="number"
        min={1}
        step={1}
        placeholder="Sin costo"
        aria-label={`Costo por hora de ${user.name}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          const cost = Number(value);
          if (value && cost !== user.hourly_cost) onSave(cost);
        }}
        className="w-24 rounded border px-2 py-1 text-right tabular-nums"
      />
    </label>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: el campo llega en `children`.
    <label className="flex flex-col gap-1">
      <span className="text-xs text-gray-600">{label}</span>
      {children}
    </label>
  );
}
