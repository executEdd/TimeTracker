// Bandeja del día (spec §6): el contador revisa sus bloques, los corrige, marca reprocesos y
// confirma. Nada llega a los reportes sin confirmarse.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Block, BlockPatch, Client, Process } from '../api/provisional';
import BlockTable from '../components/BlockTable';
import ManualActivityDialog from '../components/ManualActivityDialog';
import SplitDialog from '../components/SplitDialog';
import { daySummary } from '../lib/blocks';
import { formatHM, todayInMexico } from '../lib/time';

// Jornada contra la que se compara el día. Pasará a venir de Ajustes (W8).
const WORKDAY_SECONDS = 8 * 3600;

// El mensaje del backend si lo trae; si no, uno genérico.
const messageOf = (error: unknown, fallback: string) =>
  (error as { message?: string } | undefined)?.message ?? fallback;

export default function DailyReview() {
  const [date, setDate] = useState(todayInMexico);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'split' | 'manual' | null>(null);

  useEffect(() => {
    api.GET('/catalog/clients').then(({ data }) => setClients(data ?? []));
    api.GET('/catalog/processes').then(({ data }) => setProcesses(data ?? []));
  }, []);

  const load = useCallback(async () => {
    setSelected(new Set());
    const { data, error } = await api.GET('/blocks', { params: { query: { date } } });
    if (error) setError('No se pudieron cargar los bloques del día');
    // Los descartados no se muestran ni cuentan.
    setBlocks((data ?? []).filter((b) => b.status !== 'DISCARDED'));
  }, [date]);

  useEffect(() => {
    setBlocks(null);
    load();
  }, [load]);

  async function patchBlock(id: string, patch: BlockPatch) {
    setError(null);
    const { data, error } = await api.PATCH('/blocks/{id}', {
      params: { path: { id } },
      body: patch,
    });
    if (error || !data) return setError(messageOf(error, 'No se pudo guardar el cambio'));
    setBlocks((current) => current?.map((b) => (b.id === id ? data : b)) ?? null);
  }

  // Corre una acción de la bandeja; si sale bien, vuelve a cargar el día.
  async function run(action: () => Promise<{ error?: unknown }>) {
    setError(null);
    setDialog(null);
    const { error } = await action();
    if (error) setError(messageOf(error, 'No se pudo completar la acción'));
    await load();
  }

  const ids = [...selected];
  const pending = (blocks ?? []).filter((b) => b.status === 'PENDING');
  const toSplit = ids.length === 1 ? blocks?.find((b) => b.id === ids[0]) : undefined;

  const confirmSelected = () => run(() => api.POST('/blocks/confirm', { body: { ids } }));

  const confirmDay = () => {
    if (!window.confirm('¿Confirmar todos los bloques pendientes del día? Ya no se podrán editar.'))
      return;
    run(() => api.POST('/blocks/confirm', { body: { date } }));
  };

  const merge = () => run(() => api.POST('/blocks/merge', { body: { ids } }));

  const discard = () => {
    const what = ids.length === 1 ? 'el bloque seleccionado' : `los ${ids.length} bloques`;
    if (!window.confirm(`¿Descartar ${what}? Su tiempo no contará.`)) return;
    run(async () => {
      for (const id of ids) {
        const { error } = await api.POST('/blocks/{id}/discard', { params: { path: { id } } });
        if (error) return { error };
      }
      return {};
    });
  };

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const all = pending.map((b) => b.id);
    setSelected((current) => (all.every((id) => current.has(id)) ? new Set() : new Set(all)));
  }

  const summary = daySummary(blocks ?? []);
  const progress = Math.min(100, (summary.totalSeconds / WORKDAY_SECONDS) * 100);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Revisión diaria</h1>
          <input
            type="date"
            aria-label="Fecha"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="rounded border px-2 py-1 text-sm"
          />
        </div>
        <div className="flex items-center gap-4 text-sm">
          {summary.unclassified > 0 && (
            <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">
              {summary.unclassified} sin clasificar
            </span>
          )}
          <div className="w-56 space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-500">Total del día</span>
              <span className="font-mono tabular-nums">
                {formatHM(summary.totalSeconds)} de {formatHM(WORKDAY_SECONDS)}
              </span>
            </div>
            <div className="h-2 rounded bg-gray-200">
              <div className="h-2 rounded bg-gray-800" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 rounded bg-gray-50 px-3 py-2 text-sm">
        {ids.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-gray-600">
              {ids.length} {ids.length === 1 ? 'seleccionado' : 'seleccionados'}
            </span>
            <ActionButton onClick={confirmSelected}>Confirmar</ActionButton>
            <ActionButton onClick={merge} disabled={ids.length < 2}>
              Unir
            </ActionButton>
            <ActionButton onClick={() => setDialog('split')} disabled={!toSplit}>
              Dividir
            </ActionButton>
            <ActionButton onClick={discard} danger>
              Descartar
            </ActionButton>
          </div>
        ) : (
          <span className="text-gray-500">
            Selecciona bloques para confirmarlos, unirlos o dividirlos.
          </span>
        )}
        <div className="flex gap-2">
          <ActionButton onClick={() => setDialog('manual')}>+ Actividad manual</ActionButton>
          <ActionButton onClick={confirmDay} disabled={pending.length === 0} primary>
            Confirmar todo el día
          </ActionButton>
        </div>
      </div>

      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {blocks === null ? (
        <p className="text-sm text-gray-500">Cargando…</p>
      ) : blocks.length === 0 ? (
        <p className="text-sm text-gray-500">No hay actividad registrada este día.</p>
      ) : (
        <BlockTable
          blocks={blocks}
          clients={clients}
          processes={processes}
          selected={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onPatch={patchBlock}
        />
      )}

      {dialog === 'split' && toSplit && (
        <SplitDialog
          block={toSplit}
          clients={clients}
          processes={processes}
          onClose={() => setDialog(null)}
          onSubmit={(body) =>
            run(() =>
              api.POST('/blocks/{id}/split', { params: { path: { id: toSplit.id } }, body }),
            )
          }
        />
      )}
      {dialog === 'manual' && (
        <ManualActivityDialog
          date={date}
          clients={clients}
          processes={processes}
          onClose={() => setDialog(null)}
          onSubmit={(body) => run(() => api.POST('/blocks', { body }))}
        />
      )}
    </div>
  );
}

interface ActionButtonProps {
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}

function ActionButton({ onClick, disabled, primary, danger, children }: ActionButtonProps) {
  const style = primary
    ? 'bg-gray-900 text-white'
    : danger
      ? 'border border-red-300 bg-white text-red-700'
      : 'border bg-white text-gray-800';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded px-3 py-1 ${style} disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
