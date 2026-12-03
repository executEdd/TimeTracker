// Tarifas por cliente con vigencia. Las de un mismo cliente no se traslapan (lo valida el backend).
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Client, ClientRate, NewRateInput } from '../../api/provisional';
import { formatMoney } from '../reports/charts';
import { Field, messageOf } from './UsersSection';

const EMPTY: NewRateInput = { client_id: '', hourly_rate: 0, valid_from: '', valid_to: null };

const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export default function RatesSection() {
  const [rates, setRates] = useState<ClientRate[] | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<NewRateInput>(EMPTY);

  const load = useCallback(async () => {
    const { data, error } = await api.GET('/rates');
    if (data) setRates(data);
    else setError(messageOf(error));
  }, []);

  useEffect(() => {
    load();
    api.GET('/catalog/clients').then(({ data }) => setClients(data ?? []));
  }, [load]);

  async function run(call: Promise<{ error?: unknown }>) {
    setError(null);
    const { error } = await call;
    if (error) setError(messageOf(error));
    await load();
    return !error;
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await run(api.POST('/rates', { body: draft }))) setDraft(EMPTY);
  }

  function remove(rate: ClientRate) {
    if (
      window.confirm(
        `¿Eliminar la tarifa de ${rate.client_name} desde ${dateLabel(rate.valid_from)}?`,
      )
    )
      run(api.DELETE('/rates/{id}', { params: { path: { id: rate.id } } }));
  }

  const sorted = [...(rates ?? [])].sort(
    (a, b) =>
      a.client_name.localeCompare(b.client_name) || b.valid_from.localeCompare(a.valid_from),
  );

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Tarifas por cliente</h2>
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!rates && !error && <p className="text-sm text-gray-500">Cargando…</p>}
      {rates && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-gray-500">
              <th className="py-2">Cliente</th>
              <th className="py-2 text-right">Tarifa por hora</th>
              <th className="py-2 pl-6">Vigencia</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} className={`border-b ${r.valid_to ? 'text-gray-500' : ''}`}>
                <td className="py-2 font-medium">{r.client_name}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(r.hourly_rate)}</td>
                <td className="py-2 pl-6">
                  {dateLabel(r.valid_from)} – {r.valid_to ? dateLabel(r.valid_to) : 'sin fin'}
                  {!r.valid_to && (
                    <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-xs text-green-800">
                      Vigente
                    </span>
                  )}
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    className="text-xs text-red-700 hover:underline"
                  >
                    Eliminar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form onSubmit={create} className="flex flex-wrap items-end gap-2 text-sm">
        <Field label="Cliente">
          <select
            required
            value={draft.client_id}
            onChange={(e) => setDraft({ ...draft, client_id: e.target.value })}
            className="rounded border bg-white px-2 py-1"
          >
            <option value="">Elige…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tarifa por hora (MXN)">
          <input
            type="number"
            required
            min={1}
            step={1}
            value={draft.hourly_rate || ''}
            onChange={(e) => setDraft({ ...draft, hourly_rate: Number(e.target.value) })}
            className="w-28 rounded border px-2 py-1 text-right"
          />
        </Field>
        <Field label="Desde">
          <input
            type="date"
            required
            value={draft.valid_from}
            onChange={(e) => setDraft({ ...draft, valid_from: e.target.value })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <Field label="Hasta (opcional)">
          <input
            type="date"
            value={draft.valid_to ?? ''}
            onChange={(e) => setDraft({ ...draft, valid_to: e.target.value || null })}
            className="rounded border px-2 py-1"
          />
        </Field>
        <button type="submit" className="rounded bg-gray-900 px-3 py-1.5 text-white">
          + Agregar tarifa
        </button>
      </form>
      <p className="text-xs text-gray-500">
        Si la nueva tarifa empieza después de la vigente, la vigente se cierra el día anterior.
      </p>
    </section>
  );
}
