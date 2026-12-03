// Alta o edición de un cliente con sus reglas de clasificación (spec §3): alias, carpetas y
// empresas de Aspel.
import { type FormEvent, useState } from 'react';
import type { Client, ClientInput, UserRow } from '../../api/provisional';
import { Field } from '../admin/UsersSection';
import Modal from '../Modal';
import ChipsInput from './ChipsInput';

interface Props {
  client: Client | null;
  users: UserRow[] | null;
  error: string | null;
  onSubmit: (input: ClientInput) => void;
  onClose: () => void;
}

const EMPTY: ClientInput = {
  name: '',
  rfc: '',
  type: 'MORAL',
  active: true,
  responsible_user_id: null,
  aliases: [],
  folder_paths: [],
  aspel_companies: [],
};

export default function ClientDialog({ client, users, error, onSubmit, onClose }: Props) {
  const [form, setForm] = useState<ClientInput>(() => {
    if (!client) return EMPTY;
    const { id: _id, ...rest } = client;
    return rest;
  });
  const set = (patch: Partial<ClientInput>) => setForm((f) => ({ ...f, ...patch }));

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(form);
  }

  return (
    <Modal title={client ? `Editar ${client.name}` : 'Nuevo cliente'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <Field label="Nombre">
          <input
            required
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="RFC">
            <input
              required
              maxLength={13}
              value={form.rfc}
              onChange={(e) => set({ rfc: e.target.value.toUpperCase() })}
              className="rounded border px-2 py-1 font-mono"
            />
          </Field>
          <Field label="Tipo">
            <select
              value={form.type}
              onChange={(e) => set({ type: e.target.value as ClientInput['type'] })}
              className="rounded border bg-white px-2 py-1"
            >
              <option value="MORAL">Persona moral</option>
              <option value="FISICA">Persona física</option>
            </select>
          </Field>
        </div>
        {users && (
          <Field label="Responsable">
            <select
              value={form.responsible_user_id ?? ''}
              onChange={(e) => set({ responsible_user_id: e.target.value || null })}
              className="rounded border bg-white px-2 py-1"
            >
              <option value="">Sin responsable</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <ChipsInput
          label="Alias (palabra completa en el nombre del archivo)"
          values={form.aliases}
          onChange={(aliases) => set({ aliases })}
          placeholder="BS"
        />
        <ChipsInput
          label="Carpetas"
          values={form.folder_paths}
          onChange={(folder_paths) => set({ folder_paths })}
          placeholder="Z:\Clientes\NOMBRE"
        />
        <ChipsInput
          label="Empresas de Aspel"
          values={form.aspel_companies}
          onChange={(aspel_companies) => set({ aspel_companies })}
          placeholder="Empresa 04"
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => set({ active: e.target.checked })}
          />
          Activo
        </label>
        {error && <p className="rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded border px-3 py-1.5">
            Cancelar
          </button>
          <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-white">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
