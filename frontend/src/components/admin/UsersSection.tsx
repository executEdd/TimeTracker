// Usuarios: alta, rol, activo y costo por hora. Uno no puede quitarse a sí mismo el rol ni el acceso.
import { Plus } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { NewUserInput, UserRow } from '../../api/types';
import { ROLE_LABELS, ROLES } from '../../auth/roles';
import { getSession, type Role } from '../../auth/session';
import { messageOf } from '../../lib/errors';
import Alert from '../ui/Alert';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { Checkbox, Field, Input, Select } from '../ui/controls';
import { cx } from '../ui/cx';
import DataTable from '../ui/DataTable';
import { Reveal } from '../ui/EmptyState';

const EMPTY: NewUserInput = { name: '', email: '', role: 'OPERATOR', password: '' };

export default function UsersSection() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({});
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
    // Sin las fotos se ven las iniciales.
    api
      .GET('/avatars')
      .then(
        ({ data }) => data && setAvatars(Object.fromEntries(data.map((a) => [a.user_id, a.image]))),
      )
      .catch(() => {});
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
    <Card title="Usuarios">
      {error && (
        <div className="px-5 pt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <Reveal loading={!users && !error} message="Buscando al equipo">
        {users && (
          <DataTable bare>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Activo</th>
                <th className="text-right">Costo por hora</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={cx(!u.active && 'text-ink-3')}>
                  <td className="font-medium">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={u.name} image={avatars[u.id]} className="size-7 text-xs" />
                      {u.name}
                    </span>
                  </td>
                  <td className="text-ink-2">{u.email}</td>
                  <td>
                    <Select
                      aria-label={`Rol de ${u.name}`}
                      value={u.role}
                      disabled={u.id === myId}
                      onChange={(e) => patch(u.id, { role: e.target.value as Role })}
                      className="h-8"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td>
                    <Checkbox
                      switch
                      aria-label={`${u.name} activo`}
                      checked={u.active}
                      disabled={u.id === myId}
                      onChange={(e) => patch(u.id, { active: e.target.checked })}
                    />
                  </td>
                  <td className="text-right">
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
          </DataTable>
        )}
      </Reveal>

      <form
        onSubmit={create}
        className="grid grid-cols-[1fr_1.2fr_10rem_1fr_auto] items-end gap-3 border-line border-t p-5"
      >
        <Field label="Nombre">
          <Input
            required
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field label="Correo">
          <Input
            type="email"
            required
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
        </Field>
        <Field label="Rol">
          <Select
            value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Contraseña inicial">
          <Input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={draft.password}
            onChange={(e) => setDraft({ ...draft, password: e.target.value })}
          />
        </Field>
        <Button type="submit" variant="primary" icon={Plus}>
          Agregar usuario
        </Button>
      </form>
    </Card>
  );
}

// Costo en pesos; se guarda al salir del campo si cambió.
function CostInput({ user, onSave }: { user: UserRow; onSave: (cost: number) => void }) {
  const [value, setValue] = useState(user.hourly_cost?.toString() ?? '');
  useEffect(() => setValue(user.hourly_cost?.toString() ?? ''), [user.hourly_cost]);

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-ink-3">$</span>
      <Input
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
        className="h-8 w-28 text-right tabular-nums"
      />
    </span>
  );
}
