// Alta o edición de una actividad con sus reglas (spec §3): ejecutables, palabras clave y URLs.
import { type FormEvent, useState } from 'react';
import type { Process, ProcessInput } from '../../api/provisional';
import { Field } from '../admin/UsersSection';
import Modal from '../Modal';
import ChipsInput from './ChipsInput';

interface Props {
  process: Process | null;
  error: string | null;
  onSubmit: (input: ProcessInput) => void;
  onClose: () => void;
}

const EMPTY: ProcessInput = {
  name: '',
  color: '#6b7280',
  executables: [],
  keywords: [],
  url_patterns: [],
  is_external: false,
  active: true,
};

export default function ProcessDialog({ process, error, onSubmit, onClose }: Props) {
  const [form, setForm] = useState<ProcessInput>(() => {
    if (!process) return EMPTY;
    const { id: _id, ...rest } = process;
    return rest;
  });
  const set = (patch: Partial<ProcessInput>) => setForm((f) => ({ ...f, ...patch }));

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(form);
  }

  return (
    <Modal title={process ? `Editar ${process.name}` : 'Nueva actividad'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Field label="Nombre">
              <input
                required
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                className="rounded border px-2 py-1"
              />
            </Field>
          </div>
          <Field label="Color">
            <input
              type="color"
              value={form.color}
              onChange={(e) => set({ color: e.target.value })}
              className="h-8 w-12 rounded border"
            />
          </Field>
        </div>
        <ChipsInput
          label="Ejecutables"
          values={form.executables}
          onChange={(executables) => set({ executables })}
          placeholder="NOI.exe"
        />
        <ChipsInput
          label="Palabras clave (en el título o el archivo)"
          values={form.keywords}
          onChange={(keywords) => set({ keywords })}
          placeholder="nómina"
        />
        <ChipsInput
          label="URLs (parte de la dirección)"
          values={form.url_patterns}
          onChange={(url_patterns) => set({ url_patterns })}
          placeholder="sat.gob.mx"
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.is_external}
            onChange={(e) => set({ is_external: e.target.checked })}
          />
          Actividad fuera de la computadora (llamada, reunión, visita)
        </label>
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
