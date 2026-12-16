// Tabla de bloques del día (spec §6): una fila por bloque, con cliente, proceso, trazabilidad,
// tiempo, origen y reproceso. La fila seleccionada lleva el filo dorado; los bloques confirmados
// se ven atenuados, con candado, y no se editan. Con IA (decisión 010), un bloque sin cliente
// puede pedir una sugerencia y cada bloque, una nota escrita por la IA.
import { ChevronDown, Lock, Sparkles } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type {
  ActivityEvent,
  AiSuggestion,
  Block,
  BlockPatch,
  Client,
  Process,
} from '../../api/types';
import { useAiEnabled } from '../../lib/ai';
import { effectiveSeconds } from '../../lib/blocks';
import { messageOf } from '../../lib/errors';
import { formatHM } from '../../lib/time';
import BlockAiSuggestion from '../ai/BlockAiSuggestion';
import BlockNote from '../ai/BlockNote';
import Alert from '../ui/Alert';
import { Checkbox, Select } from '../ui/controls';
import { cx } from '../ui/cx';
import DataTable from '../ui/DataTable';
import IconButton from '../ui/IconButton';
import ClientSelect from './ClientSelect';
import TimeEditor from './TimeEditor';
import ToolTags from './ToolTags';
import TraceList from './TraceList';

interface Props {
  blocks: Block[];
  clients: Client[];
  processes: Process[];
  /** El día de otro usuario: se ve, pero no se selecciona ni se edita. */
  readOnly?: boolean;
  /** Sube con cada "Sugerir con Conti": los bloques sin clasificar piden su sugerencia. */
  suggestAll?: number;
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

export default function BlockTable(props: Props) {
  const { blocks, readOnly, selected, onToggleAll } = props;
  const editable = blocks.filter((b) => b.status === 'PENDING');
  const allSelected = editable.length > 0 && editable.every((b) => selected.has(b.id));

  return (
    <DataTable>
      <thead>
        <tr>
          <th className="w-10">
            {!readOnly && (
              <Checkbox
                aria-label="Seleccionar todos"
                checked={allSelected}
                onChange={onToggleAll}
              />
            )}
          </th>
          <th>Cliente</th>
          <th>Actividad</th>
          <th>Trazabilidad</th>
          <th>Tiempo</th>
          <th>Origen</th>
          <th>Reproceso</th>
        </tr>
      </thead>
      <tbody>
        {blocks.map((block) => (
          <BlockRow key={block.id} block={block} {...props} />
        ))}
      </tbody>
    </DataTable>
  );
}

function BlockRow({
  block,
  clients,
  processes,
  readOnly,
  suggestAll = 0,
  selected,
  onToggle,
  onPatch,
}: Props & { block: Block }) {
  const [editingTime, setEditingTime] = useState(false);
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [askCause, setAskCause] = useState(false);
  const aiEnabled = useAiEnabled();
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const confirmed = block.status !== 'PENDING';
  const locked = confirmed || Boolean(readOnly);
  const isSelected = selected.has(block.id);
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

  async function suggest() {
    setSuggesting(true);
    setAiError(null);
    const { data, error } = await api.POST('/ai/blocks/{id}/suggestion', {
      params: { path: { id: block.id } },
    });
    setSuggesting(false);
    if (error || !data) return setAiError(messageOf(error, 'Conti no pudo sugerir'));
    setSuggestion(data);
  }

  // "Sugerir con Conti" del aviso de la revisión: cada bloque sin clasificar pide la suya.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo reacciona al clic del aviso
  useEffect(() => {
    if (suggestAll > 0 && aiEnabled && !locked && block.client_id === null) suggest();
  }, [suggestAll]);

  return (
    <Fragment>
      <tr
        data-locked={locked || undefined}
        className={cx(
          'align-middle',
          confirmed && 'text-ink-3 [&_select]:opacity-60',
          isSelected && 'bg-raised/70 shadow-[inset_2px_0_0_var(--color-accent)]',
        )}
      >
        <td>
          {confirmed ? (
            <Lock size={14} strokeWidth={1.75} aria-label="Confirmado" className="text-ink-3" />
          ) : readOnly ? null : (
            <Checkbox
              aria-label="Seleccionar bloque"
              checked={isSelected}
              onChange={() => onToggle(block.id)}
            />
          )}
        </td>
        {/* Ancho para "Sin clasificar" completo junto al botón de Conti. */}
        <td className="w-56">
          <div className="flex items-center gap-1">
            <ClientSelect
              clients={clients}
              value={block.client_id}
              disabled={locked}
              onChange={(client_id) => onPatch(block.id, { client_id })}
            />
            {aiEnabled && !locked && block.client_id === null && (
              <IconButton
                icon={Sparkles}
                label={
                  suggesting ? 'Conti está pensando…' : 'Sugerir cliente y actividad con Conti'
                }
                disabled={suggesting}
                onClick={suggest}
                ai
                className={suggesting ? 'animate-pulse' : undefined}
              />
            )}
          </div>
        </td>
        <td className="w-80">
          <div className="flex items-center gap-2">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: block.process_color }}
            />
            <Select
              aria-label="Actividad"
              value={block.process_id ?? ''}
              disabled={locked}
              onChange={(e) => onPatch(block.id, { process_id: e.target.value })}
              title={block.process_name}
              className="w-full min-w-64"
            >
              {/* El backend manda process_id null cuando no detectó la actividad. */}
              {block.process_id === null && (
                <option value="" disabled>
                  Sin actividad
                </option>
              )}
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
        </td>
        <td>
          <button
            type="button"
            onClick={toggleTrace}
            title="Ver archivos y páginas"
            aria-expanded={expanded}
            className="group -mx-1.5 flex items-center gap-1.5 rounded-lg px-1.5 py-1 transition hover:bg-raised/60 active:scale-[0.98]"
          >
            <ToolTags tools={block.tools} />
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              className={cx(
                'shrink-0 text-ink-3 transition-transform group-hover:text-ink',
                expanded && 'rotate-180',
              )}
            />
          </button>
        </td>
        <td>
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
              className="rounded-lg px-1.5 py-0.5 font-mono tabular-nums transition enabled:hover:bg-raised enabled:active:scale-[0.96]"
            >
              {formatHM(seconds)}
              {block.adjusted_seconds !== null && (
                <span className="ml-1.5 text-ink-3 text-xs line-through">
                  {formatHM(block.measured_seconds)}
                </span>
              )}
            </button>
          )}
        </td>
        <td className={cx('text-xs', block.origin === 'AUTO' ? 'text-ink-3' : 'text-ink-2')}>
          {ORIGIN_LABELS[block.origin]}
        </td>
        <td>
          <div className="flex items-center gap-2">
            <Checkbox
              aria-label="Reproceso"
              checked={showCause}
              disabled={locked}
              onChange={(e) => toggleRework(e.target.checked)}
            />
            {showCause && (
              <Select
                aria-label="¿Quién lo causó?"
                value={block.rework_cause ?? ''}
                disabled={locked}
                onChange={(e) =>
                  onPatch(block.id, {
                    is_rework: true,
                    rework_cause: e.target.value as 'CLIENT' | 'FIRM',
                  })
                }
                className={cx('h-8 text-xs', !block.rework_cause && 'border-warn/50 text-warn')}
              >
                <option value="" disabled>
                  ¿Quién lo causó?
                </option>
                <option value="CLIENT">Cliente</option>
                <option value="FIRM">Despacho</option>
              </Select>
            )}
          </div>
        </td>
      </tr>
      {!locked && (suggestion || aiError) && (
        <tr className="bg-page/40">
          <td />
          <td colSpan={6}>
            {aiError ? (
              <Alert>{aiError}</Alert>
            ) : (
              suggestion && (
                <BlockAiSuggestion
                  suggestion={suggestion}
                  onApply={(patch) => {
                    setSuggestion(null);
                    onPatch(block.id, patch);
                  }}
                  onClose={() => setSuggestion(null)}
                />
              )
            )}
          </td>
        </tr>
      )}
      {expanded && (
        <tr className="bg-page/40">
          <td />
          <td colSpan={6}>
            <div className="space-y-4">
              <TraceList events={events} />
              <BlockNote
                key={block.notes ?? ''}
                block={block}
                locked={locked}
                aiEnabled={aiEnabled}
                onPatch={onPatch}
              />
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
