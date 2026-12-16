// Catálogo: clientes y actividades (el catálogo de actividades del despacho) con las reglas que usa la clasificación automática (spec §3).
import { Pencil, Plus } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Client, ClientInput, Process, ProcessInput, UserRow } from '../api/types';
import { getSession, isAdmin } from '../auth/session';
import { Chips } from '../components/catalog/ChipsInput';
import ClientDialog from '../components/catalog/ClientDialog';
import ProcessDialog from '../components/catalog/ProcessDialog';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { cx } from '../components/ui/cx';
import DataTable from '../components/ui/DataTable';
import { Reveal } from '../components/ui/EmptyState';
import IconButton from '../components/ui/IconButton';
import PageHeader from '../components/ui/PageHeader';
import Tabs from '../components/ui/Tabs';
import { messageOf } from '../lib/errors';

type Tab = 'clients' | 'processes';

const TABS = [
  { id: 'clients', label: 'Clientes' },
  { id: 'processes', label: 'Actividades' },
] as const;
type Editing = { tab: 'clients'; item: Client | null } | { tab: 'processes'; item: Process | null };

export default function Catalog() {
  const [tab, setTab] = useState<Tab>('clients');
  const [clients, setClients] = useState<Client[] | null>(null);
  const [processes, setProcesses] = useState<Process[] | null>(null);
  // Solo Administrador y Superusuario pueden leer /users; a los demás no se les muestra el responsable.
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Solo Administrador y Superusuario editan (el backend rechaza a los demás): para el resto es consulta.
  const admin = isAdmin(getSession()?.user);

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
    <div className="space-y-6">
      <PageHeader
        title="Catálogo"
        description="Clientes y actividades, con las reglas de la clasificación automática"
      >
        {admin ? (
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => open({ tab, item: null } as Editing)}
          >
            {tab === 'clients' ? 'Nuevo cliente' : 'Nueva actividad'}
          </Button>
        ) : (
          <span className="text-ink-3 text-sm">Solo consulta: lo edita administración</span>
        )}
      </PageHeader>

      <Tabs items={TABS} value={tab} onChange={setTab} />

      <Reveal
        loading={(tab === 'clients' ? clients : processes) === null}
        message={tab === 'clients' ? 'Buscando a los clientes' : 'Buscando las actividades'}
      >
        {tab === 'clients' && clients && (
          <DataTable>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RFC</th>
                <th>Tipo</th>
                {users && <th>Responsable</th>}
                <th>Alias</th>
                <th>Carpetas</th>
                <th>Empresas Aspel</th>
                {admin && <th />}
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className={cx(!c.active && 'text-ink-3')}>
                  <td className="font-medium">
                    {c.name}
                    {!c.active && (
                      <span className="ml-2 font-normal text-ink-3 text-xs">Inactivo</span>
                    )}
                  </td>
                  <td className="font-mono text-ink-2 text-xs">{c.rfc}</td>
                  <td className="text-ink-2">{c.type === 'MORAL' ? 'Moral' : 'Física'}</td>
                  {users && <td className="text-ink-2">{userName(c.responsible_user_id)}</td>}
                  <td>
                    <Chips values={c.aliases} />
                  </td>
                  <td>
                    <Chips values={c.folder_paths} />
                  </td>
                  <td>
                    <Chips values={c.aspel_companies} />
                  </td>
                  {admin && (
                    <td className="text-right">
                      <IconButton
                        icon={Pencil}
                        label={`Editar ${c.name}`}
                        onClick={() => open({ tab: 'clients', item: c })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}

        {tab === 'processes' && processes && (
          <DataTable>
            <thead>
              <tr>
                <th>Actividad</th>
                <th>Ejecutables</th>
                <th>Palabras clave</th>
                <th>URLs</th>
                {admin && <th />}
              </tr>
            </thead>
            <tbody>
              {processes.map((p) => (
                <tr key={p.id} className={cx(!p.active && 'text-ink-3')}>
                  <td className="font-medium">
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      {p.name}
                      {p.is_external && <Badge>Fuera de la PC</Badge>}
                      {!p.active && (
                        <span className="font-normal text-ink-3 text-xs">Inactivo</span>
                      )}
                    </span>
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
                  {admin && (
                    <td className="text-right">
                      <IconButton
                        icon={Pencil}
                        label={`Editar ${p.name}`}
                        onClick={() => open({ tab: 'processes', item: p })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Reveal>

      <AnimatePresence>
        {editing?.tab === 'clients' && (
          <ClientDialog
            key="client"
            client={editing.item}
            users={users}
            error={error}
            onSubmit={(input) => saveClient(editing.item?.id, input)}
            onClose={() => setEditing(null)}
          />
        )}
        {editing?.tab === 'processes' && (
          <ProcessDialog
            key="process"
            process={editing.item}
            error={error}
            onSubmit={(input) => saveProcess(editing.item?.id, input)}
            onClose={() => setEditing(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
