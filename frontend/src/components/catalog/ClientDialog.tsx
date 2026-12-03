// Alta o edición de un cliente con sus reglas de clasificación (spec §3): alias, carpetas y
// empresas de Aspel.
import { type FormEvent, useState } from 'react';
import type { Client, ClientInput, UserRow } from '../../api/provisional';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import { Field, Input, Select } from '../ui/controls';
import Modal, { ModalActions } from '../ui/Modal';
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
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nombre">
          <Input required value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="RFC">
            <Input
              required
              maxLength={13}
              value={form.rfc}
              onChange={(e) => set({ rfc: e.target.value.toUpperCase() })}
              className="font-mono"
            />
          </Field>
          <Field label="Tipo">
            <Select
              value={form.type}
              onChange={(e) => set({ type: e.target.value as ClientInput['type'] })}
            >
              <option value="MORAL">Persona moral</option>
              <option value="FISICA">Persona física</option>
            </Select>
          </Field>
        </div>
        {users && (
          <Field label="Responsable">
            <Select
              value={form.responsible_user_id ?? ''}
              onChange={(e) => set({ responsible_user_id: e.target.value || null })}
            >
              <option value="">Sin responsable</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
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
        <label className="flex items-center gap-2 text-ink-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={form.active}
            onChange={(e) => set({ active: e.target.checked })}
          />
          Activo
        </label>
        {error && <Alert>{error}</Alert>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary">
            Guardar
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
