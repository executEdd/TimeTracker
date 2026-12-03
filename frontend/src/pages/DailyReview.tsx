// Bandeja del día (spec §6): el contador revisa sus bloques, los corrige y marca reprocesos.
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Block, BlockPatch, Client, Process } from '../api/provisional';
import BlockTable from '../components/BlockTable';
import { daySummary } from '../lib/blocks';
import { formatHM, todayInMexico } from '../lib/time';

// Jornada contra la que se compara el día. Pasará a venir de Ajustes (W8).
const WORKDAY_SECONDS = 8 * 3600;

export default function DailyReview() {
  const [date, setDate] = useState(todayInMexico);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.GET('/catalog/clients').then(({ data }) => setClients(data ?? []));
    api.GET('/catalog/processes').then(({ data }) => setProcesses(data ?? []));
  }, []);

  useEffect(() => {
    setBlocks(null);
    setSelected(new Set());
    api.GET('/blocks', { params: { query: { date } } }).then(({ data, error }) => {
      if (error) setError('No se pudieron cargar los bloques del día');
      setBlocks(data ?? []);
    });
  }, [date]);

  async function patchBlock(id: string, patch: BlockPatch) {
    setError(null);
    const { data, error } = await api.PATCH('/blocks/{id}', {
      params: { path: { id } },
      body: patch,
    });
    if (error || !data) return setError('No se pudo guardar el cambio');
    setBlocks((current) => current?.map((b) => (b.id === id ? data : b)) ?? null);
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const pending = (blocks ?? []).filter((b) => b.status === 'PENDING').map((b) => b.id);
    setSelected((current) =>
      pending.every((id) => current.has(id)) ? new Set() : new Set(pending),
    );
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
    </div>
  );
}
