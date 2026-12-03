// Ajustes del despacho: umbral de inactividad del agente (3 a 10 min) y jornada en horas.
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Settings as SettingsData } from '../api/provisional';

export default function Settings() {
  const [form, setForm] = useState<SettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.GET('/settings').then(({ data }) => {
      if (data) setForm(data);
      else setError('No se pudieron cargar los ajustes');
    });
  }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setSaved(false);
    const { data, error } = await api.PUT('/settings', { body: form });
    if (!data) {
      setError((error as { message?: string } | undefined)?.message ?? 'No se pudo guardar');
      return;
    }
    setForm(data);
    setSaved(true);
  }

  const change = (key: keyof SettingsData) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => f && { ...f, [key]: Number(e.target.value) });
  };

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">Ajustes</h1>
      {!form && !error && <p className="text-sm text-gray-500">Cargando…</p>}
      {form && (
        <form onSubmit={save} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Umbral de inactividad (minutos)</span>
            <input
              type="number"
              required
              min={3}
              max={10}
              step={1}
              value={form.idle_threshold_minutes}
              onChange={change('idle_threshold_minutes')}
              className="w-24 rounded border px-2 py-1"
            />
            <span className="block text-xs text-gray-500">
              De 3 a 10. Pasado este tiempo sin actividad, el agente pregunta qué hacer con él.
            </span>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Jornada (horas)</span>
            <input
              type="number"
              required
              min={1}
              max={12}
              step={0.5}
              value={form.workday_hours}
              onChange={change('workday_hours')}
              className="w-24 rounded border px-2 py-1"
            />
            <span className="block text-xs text-gray-500">
              Contra ella se mide el tiempo no registrado de cada día.
            </span>
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white">
              Guardar
            </button>
            {saved && <span className="text-sm text-green-800">✓ Guardado</span>}
          </div>
        </form>
      )}
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
