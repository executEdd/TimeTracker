// Tabla de bloques del día (spec §6): una fila por bloque, con cliente, proceso, trazabilidad,
// tiempo, origen y reproceso. Los bloques confirmados se ven atenuados y no se editan.
import { Fragment, useState } from 'react';
import { api } from '../api/client';
import type { ActivityEvent, Block, BlockPatch, Client, Process } from '../api/provisional';
import { effectiveSeconds } from '../lib/blocks';
import { formatHM } from '../lib/time';
import ClientSelect from './ClientSelect';
import TimeEditor from './TimeEditor';

interface Props {
  blocks: Block[];
  clients: Client[];
  processes: Process[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onPatch: (id: string, patch: BlockPatch) => void;
}

const ORIGIN_LABELS: Record<Block['origin'], string> = {
  AUTO: 'Automático',
  ADJUSTED: 'Ajustado',
  MANUAL: 'Manual',
};

const ORIGIN_STYLES: Record<Block['origin'], string> = {
  AUTO: 'bg-gray-100 text-gray-700',
  ADJUSTED: 'bg-blue-50 text-blue-700',
  MANUAL: 'bg-purple-50 text-purple-700',
};

// Cómo se ve cada herramienta en la columna de trazabilidad.
const TOOLS: Record<string, { label: string; style: string }> = {
  'EXCEL.EXE': { label: 'Excel', style: 'bg-green-100 text-green-800' },
  'NOI.exe': { label: 'NOI', style: 'bg-sky-100 text-sky-800' },
  'COI.exe': { label: 'COI', style: 'bg-indigo-100 text-indigo-800' },
  'chrome.exe': { label: 'Chrome', style: 'bg-yellow-100 text-yellow-800' },
  'msedge.exe': { label: 'Edge', style: 'bg-cyan-100 text-cyan-800' },
  'WhatsApp.exe': { label: 'WhatsApp', style: 'bg-emerald-100 text-emerald-800' },
  Teléfono: { label: 'Teléfono', style: 'bg-orange-100 text-orange-800' },
  Reunión: { label: 'Reunión', style: 'bg-teal-100 text-teal-800' },
};

const toolOf = (name: string) => TOOLS[name] ?? { label: name, style: 'bg-gray-100 text-gray-700' };

export default function BlockTable(props: Props) {
  const { blocks, selected, onToggleAll } = props;
  const editable = blocks.filter((b) => b.status === 'PENDING');
  const allSelected = editable.length > 0 && editable.every((b) => selected.has(b.id));

  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-b text-left text-xs uppercase text-gray-500">
          <th className="w-8 py-2">
            <input
              type="checkbox"
              aria-label="Seleccionar todos"
              checked={allSelected}
              onChange={onToggleAll}
            />
          </th>
          <th className="py-2">Cliente</th>
          <th className="py-2">Actividad</th>
          <th className="py-2">Trazabilidad</th>
          <th className="py-2">Tiempo</th>
          <th className="py-2">Origen</th>
          <th className="py-2">Reproceso</th>
        </tr>
      </thead>
      <tbody>
        {blocks.map((block) => (
          <BlockRow key={block.id} block={block} {...props} />
        ))}
      </tbody>
    </table>
  );
}

function BlockRow({
  block,
  clients,
  processes,
  selected,
  onToggle,
  onPatch,
}: Props & { block: Block }) {
  const [editingTime, setEditingTime] = useState(false);
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [askCause, setAskCause] = useState(false);

  const locked = block.status !== 'PENDING';
  const seconds = effectiveSeconds(block);

  async function toggleTrace() {
    setExpanded(!expanded);
    if (events) return;
    const { data } = await api.GET('/blocks/{id}/events', { params: { path: { id: block.id } } });
    setEvents(data ?? []);
  }

  function toggleRework(checked: boolean) {
    if (checked) return setAskCause(true);
    setAskCause(false);
    if (block.is_rework) onPatch(block.id, { is_rework: false, rework_cause: null });
  }

  const showCause = block.is_rework || askCause;

  return (
    <Fragment>
      <tr className={`border-b align-top ${locked ? 'opacity-50' : ''}`}>
        <td className="py-2">
          <input
            type="checkbox"
            aria-label="Seleccionar bloque"
            checked={selected.has(block.id)}
            disabled={locked}
            onChange={() => onToggle(block.id)}
          />
        </td>
        <td className="w-48 py-2 pr-3">
          <ClientSelect
            clients={clients}
            value={block.client_id}
            disabled={locked}
            onChange={(client_id) => onPatch(block.id, { client_id })}
          />
        </td>
        <td className="w-52 py-2 pr-3">
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: block.process_color }}
            />
            <select
              aria-label="Actividad"
              value={block.process_id}
              disabled={locked}
              onChange={(e) => onPatch(block.id, { process_id: e.target.value })}
              title={block.process_name}
              className="w-full min-w-60 rounded border bg-white px-2 py-1 text-sm"
            >
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </td>
        <td className="py-2 pr-3">
          <button
            type="button"
            onClick={toggleTrace}
            title="Ver archivos y páginas"
            className="flex flex-wrap items-center gap-1"
          >
            {block.tools.map((t) => (
              <span key={t} className={`rounded px-1.5 py-0.5 text-xs ${toolOf(t).style}`}>
                {toolOf(t).label}
              </span>
            ))}
            <span className="text-xs text-gray-400">{expanded ? '▴' : '▾'}</span>
          </button>
        </td>
        <td className="py-2 pr-3">
          {editingTime ? (
            <TimeEditor
              seconds={seconds}
              onCancel={() => setEditingTime(false)}
              onSave={(adjusted_seconds, adjust_reason) => {
                setEditingTime(false);
                onPatch(block.id, { adjusted_seconds, adjust_reason });
              }}
            />
          ) : (
            <button
              type="button"
              disabled={locked}
              onClick={() => setEditingTime(true)}
              title={block.adjust_reason ?? 'Editar el tiempo'}
              className="font-mono tabular-nums hover:underline disabled:no-underline"
            >
              {formatHM(seconds)}
              {block.adjusted_seconds !== null && (
                <span className="ml-1 text-xs text-gray-400 line-through">
                  {formatHM(block.measured_seconds)}
                </span>
              )}
            </button>
          )}
        </td>
        <td className="py-2 pr-3">
          <span className={`rounded px-2 py-0.5 text-xs ${ORIGIN_STYLES[block.origin]}`}>
            {ORIGIN_LABELS[block.origin]}
          </span>
        </td>
        <td className="py-2">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Reproceso"
              checked={showCause}
              disabled={locked}
              onChange={(e) => toggleRework(e.target.checked)}
            />
            {showCause && (
              <select
                aria-label="¿Quién lo causó?"
                value={block.rework_cause ?? ''}
                disabled={locked}
                onChange={(e) =>
                  onPatch(block.id, {
                    is_rework: true,
                    rework_cause: e.target.value as 'CLIENT' | 'FIRM',
                  })
                }
                className={`rounded border px-1 py-0.5 text-xs ${
                  block.rework_cause ? 'bg-white' : 'border-amber-400 bg-amber-50'
                }`}
              >
                <option value="" disabled>
                  ¿Quién lo causó?
                </option>
                <option value="CLIENT">Cliente</option>
                <option value="FIRM">Despacho</option>
              </select>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="border-b bg-gray-50">
          <td />
          <td colSpan={6} className="py-2">
            <TraceList events={events} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  });

function TraceList({ events }: { events: ActivityEvent[] | null }) {
  if (!events) return <p className="text-xs text-gray-500">Cargando…</p>;
  if (events.length === 0) return <p className="text-xs text-gray-500">Sin eventos.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {events.map((e) => (
        <li key={e.event_id} className="flex gap-3">
          <span className="w-24 shrink-0 font-mono text-gray-500">
            {timeOf(e.started_at)}–{timeOf(e.ended_at)}
          </span>
          <span className="w-24 shrink-0 font-medium">{e.window?.process_name ?? e.kind}</span>
          <span className="truncate text-gray-700">
            {e.window?.file_path ?? e.window?.url ?? e.window?.window_title ?? e.note}
          </span>
        </li>
      ))}
    </ul>
  );
}
