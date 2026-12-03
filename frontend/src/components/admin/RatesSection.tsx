// Tarifas por cliente con vigencia. Las de un mismo cliente no se traslapan (lo valida el backend).
import { Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Client, ClientRate, NewRateInput } from '../../api/provisional';
import { messageOf } from '../../lib/errors';
import { formatMoney } from '../reports/charts';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { Field, Input, Select } from '../ui/controls';
import { cx } from '../ui/cx';
import DataTable from '../ui/DataTable';
import { Reveal } from '../ui/EmptyState';
import IconButton from '../ui/IconButton';
import useConfirm from '../ui/useConfirm';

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
  const [confirm, confirmDialog] = useConfirm();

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

  async function remove(rate: ClientRate) {
    const ok = await confirm({
      title: 'Eliminar tarifa',
      message: `Se elimina la tarifa de ${rate.client_name} desde ${dateLabel(rate.valid_from)}.`,
      action: 'Eliminar',
      danger: true,
    });
    if (ok) run(api.DELETE('/rates/{id}', { params: { path: { id: rate.id } } }));
  }

  const sorted = [...(rates ?? [])].sort(
    (a, b) =>
      a.client_name.localeCompare(b.client_name) || b.valid_from.localeCompare(a.valid_from),
  );

  return (
    <Card title="Tarifas por cliente">
      {error && (
        <div className="px-5 pt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <Reveal loading={!rates && !error} message="Buscando las tarifas">
        {rates && (
          <DataTable bare>
            <thead>
              <tr>
                <th>Cliente</th>
                <th className="text-right">Tarifa por hora</th>
                <th>Vigencia</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.id} className={cx(r.valid_to && 'text-ink-3')}>
                  <td className="font-medium">{r.client_name}</td>
                  <td className="text-right tabular-nums">{formatMoney(r.hourly_rate)}</td>
                  <td className={r.valid_to ? undefined : 'text-ink-2'}>
                    <span className="inline-flex items-center gap-3">
                      {dateLabel(r.valid_from)} – {r.valid_to ? dateLabel(r.valid_to) : 'sin fin'}
                      {!r.valid_to && (
                        <span className="inline-flex items-center gap-1.5 text-positive text-xs">
                          <span className="size-1.5 rounded-full bg-positive" />
                          Vigente
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="text-right">
                    <IconButton
                      icon={Trash2}
                      label={`Eliminar la tarifa de ${r.client_name}`}
                      onClick={() => remove(r)}
                      danger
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
        className="grid grid-cols-[1.4fr_10rem_1fr_1fr_auto] items-end gap-3 border-line border-t p-5"
      >
        <Field label="Cliente">
          <Select
            required
            value={draft.client_id}
            onChange={(e) => setDraft({ ...draft, client_id: e.target.value })}
          >
            <option value="">Elige un cliente</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tarifa por hora (MXN)">
          <Input
            type="number"
            required
            min={1}
            step={1}
            value={draft.hourly_rate || ''}
            onChange={(e) => setDraft({ ...draft, hourly_rate: Number(e.target.value) })}
            className="text-right tabular-nums"
          />
        </Field>
        <Field label="Desde">
          <Input
            type="date"
            required
            value={draft.valid_from}
            onChange={(e) => setDraft({ ...draft, valid_from: e.target.value })}
          />
        </Field>
        <Field label="Hasta (opcional)">
          <Input
            type="date"
            value={draft.valid_to ?? ''}
            onChange={(e) => setDraft({ ...draft, valid_to: e.target.value || null })}
          />
        </Field>
        <Button type="submit" variant="primary" icon={Plus}>
          Agregar tarifa
        </Button>
      </form>
      <p className="px-5 pb-5 text-ink-3 text-xs">
        Si la nueva tarifa empieza después de la vigente, la vigente se cierra el día anterior.
      </p>
      {confirmDialog}
    </Card>
  );
}
