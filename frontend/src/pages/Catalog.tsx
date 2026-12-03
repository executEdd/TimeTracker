// Catálogo: clientes y actividades (el catálogo de actividades del despacho) con las reglas que usa la clasificación automática (spec §3).
import { Pencil } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Client, ClientInput, Process, ProcessInput, UserRow } from '../api/provisional';
import { messageOf } from '../components/admin/UsersSection';
import BubbleButton from '../components/BubbleButton';
import { Chips } from '../components/catalog/ChipsInput';
import ClientDialog from '../components/catalog/ClientDialog';
import ProcessDialog from '../components/catalog/ProcessDialog';
import GlassTable from '../components/GlassTable';

type Tab = 'clients' | 'processes';
type Editing = { tab: 'clients'; item: Client | null } | { tab: 'processes'; item: Process | null };

export default function Catalog() {
  const [tab, setTab] = useState<Tab>('clients');
  const [clients, setClients] = useState<Client[] | null>(null);
  const [processes, setProcesses] = useState<Process[] | null>(null);
  // Solo Administrador y Superusuario pueden leer /users; a los demás no se les muestra el responsable.
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([api.GET('/catalog/clients'), api.GET('/catalog/processes')]);
    setClients(c.data ?? []);
    setProcesses(p.data ?? []);
  }, []);

  useEffect(() => {
    load();
    api.GET('/users').then(({ data }) => setUsers(data ?? null));
  }, [load]);

  const open = (next: Editing) => {
    setError(null);
    setEditing(next);
  };

  async function save(call: Promise<{ error?: unknown }>) {
    const { error } = await call;
    if (error) return setError(messageOf(error));
    setEditing(null);
    await load();
  }

  const saveClient = (id: string | undefined, body: ClientInput) =>
    save(
      id
        ? api.PATCH('/catalog/clients/{id}', { params: { path: { id } }, body })
        : api.POST('/catalog/clients', { body }),
    );

  const saveProcess = (id: string | undefined, body: ProcessInput) =>
    save(
      id
        ? api.PATCH('/catalog/processes/{id}', { params: { path: { id } }, body })
        : api.POST('/catalog/processes', { body }),
    );

  const userName = (id: string | null) => users?.find((u) => u.id === id)?.name ?? '—';

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <h1 className="text-xl font-semibold">Catálogo</h1>
        <button
          type="button"
          onClick={() => open({ tab, item: null } as Editing)}
          className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white"
        >
          {tab === 'clients' ? '+ Nuevo cliente' : '+ Nueva actividad'}
        </button>
      </div>

      <div role="tablist" className="flex gap-1 border-b">
        {(
          [
            ['clients', 'Clientes'],
            ['processes', 'Actividades'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === id
                ? 'border-gray-900 font-semibold text-gray-900'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'clients' && clients && (
        <GlassTable>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>RFC</th>
              <th>Tipo</th>
              {users && <th>Responsable</th>}
              <th>Alias</th>
              <th>Carpetas</th>
              <th>Empresas Aspel</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id} className={`align-top ${c.active ? '' : 'text-gray-400'}`}>
                <td className="font-medium">
                  {c.name}
                  {!c.active && <span className="ml-1 text-xs">(inactivo)</span>}
                </td>
                <td className="font-mono text-xs">{c.rfc}</td>
                <td>{c.type === 'MORAL' ? 'Moral' : 'Física'}</td>
                {users && <td>{userName(c.responsible_user_id)}</td>}
                <td>
                  <Chips values={c.aliases} />
                </td>
                <td>
                  <Chips values={c.folder_paths} />
                </td>
                <td>
                  <Chips values={c.aspel_companies} />
                </td>
                <td className="text-right">
                  <BubbleButton
                    icon={Pencil}
                    label={`Editar ${c.name}`}
                    onClick={() => open({ tab: 'clients', item: c })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </GlassTable>
      )}

      {tab === 'processes' && processes && (
        <GlassTable>
          <thead>
            <tr>
              <th>Actividad</th>
              <th>Ejecutables</th>
              <th>Palabras clave</th>
              <th>URLs</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {processes.map((p) => (
              <tr key={p.id} className={`align-top ${p.active ? '' : 'text-gray-400'}`}>
                <td className="font-medium">
                  <span
                    className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  {p.name}
                  {p.is_external && (
                    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      Fuera de la PC
                    </span>
                  )}
                  {!p.active && <span className="ml-1 text-xs">(inactivo)</span>}
                </td>
                <td>
                  <Chips values={p.executables} />
                </td>
                <td>
                  <Chips values={p.keywords} />
                </td>
                <td>
                  <Chips values={p.url_patterns} />
                </td>
                <td className="text-right">
                  <BubbleButton
                    icon={Pencil}
                    label={`Editar ${p.name}`}
                    onClick={() => open({ tab: 'processes', item: p })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </GlassTable>
      )}

      {editing?.tab === 'clients' && (
        <ClientDialog
          client={editing.item}
          users={users}
          error={error}
          onSubmit={(input) => saveClient(editing.item?.id, input)}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.tab === 'processes' && (
        <ProcessDialog
          process={editing.item}
          error={error}
          onSubmit={(input) => saveProcess(editing.item?.id, input)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
