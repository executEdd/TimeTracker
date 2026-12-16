// Bandeja del día (spec §6): el contador revisa sus bloques, los corrige, marca reprocesos y
// confirma. Nada llega a los reportes sin confirmarse.
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { Block, BlockPatch, Client, Process, UserRef } from '../api/types';
import { canSee, getSession } from '../auth/session';
import ContiReviewTip from '../components/ai/ContiReviewTip';
import BlockTable from '../components/review/BlockTable';
import DayConfirmedToast from '../components/review/DayConfirmedToast';
import DayHeader from '../components/review/DayHeader';
import DayTimeline, { TIMELINE_MODES, type TimelineMode } from '../components/review/DayTimeline';
import ManualActivityDialog from '../components/review/ManualActivityDialog';
import SelectionBar from '../components/review/SelectionBar';
import SplitDialog from '../components/review/SplitDialog';
import Alert from '../components/ui/Alert';
import { Select } from '../components/ui/controls';
import EmptyState, { Reveal } from '../components/ui/EmptyState';
import Segmented from '../components/ui/Segmented';
import useConfirm from '../components/ui/useConfirm';
import { useAiEnabled } from '../lib/ai';
import { daySummary, unclassifiedWarning } from '../lib/blocks';
import { messageOf } from '../lib/errors';
import { todayInMexico } from '../lib/time';

// Jornada contra la que se compara el día mientras llegan los Ajustes (y si no se pueden leer).
const DEFAULT_WORKDAY_SECONDS = 8 * 3600;

// El agente envía cada 30 s: la bandeja se recarga cada minuto mientras está a la vista y al
// volver a la pestaña, para que lo recién trabajado aparezca sin recargar la página.
const REFRESH_MS = 60_000;

export default function DailyReview() {
  // La bandeja es la del usuario que entró. Supervisión y administración pueden elegir ver el día
  // de otro, solo para leerlo: cada quien revisa y confirma lo suyo (el backend responde 403).
  // Siempre se manda `user_id`: sin él, el backend daría los bloques de todos mezclados.
  const me = getSession()?.user;
  const canViewOthers = canSee(['SUPERVISOR', 'ADMIN', 'SUPERUSER'], me ?? null);
  const [users, setUsers] = useState<UserRef[]>([]);
  const [userId, setUserId] = useState(me?.id);
  const readOnly = userId !== me?.id;
  const [date, setDate] = useState(todayInMexico);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'split' | 'manual' | null>(null);
  const [dayConfirmed, setDayConfirmed] = useState(false);
  const [workdaySeconds, setWorkdaySeconds] = useState(DEFAULT_WORKDAY_SECONDS);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('activity');
  const [confirm, confirmDialog] = useConfirm();
  const aiEnabled = useAiEnabled();
  // Cada clic en "Sugerir con Conti" sube el contador y cada bloque sin clasificar pide su sugerencia.
  const [suggestAll, setSuggestAll] = useState(0);

  useEffect(() => {
    api.GET('/catalog/clients').then(({ data }) => setClients(data ?? []));
    api.GET('/catalog/processes').then(({ data }) => setProcesses(data ?? []));
    api.GET('/settings').then(({ data }) => {
      if (data?.workday_hours) setWorkdaySeconds(Math.round(data.workday_hours * 3600));
    });
    if (canViewOthers) api.GET('/blocks/users').then(({ data }) => setUsers(data ?? []));
  }, [canViewOthers]);

  const load = useCallback(async () => {
    setSelected(new Set());
    const { data, error } = await api.GET('/blocks', {
      params: { query: { date, user_id: userId } },
    });
    if (error) setError('No se pudieron cargar los bloques del día');
    // Los descartados no se muestran ni cuentan.
    setBlocks((data ?? []).filter((b) => b.status !== 'DISCARDED'));
  }, [date, userId]);

  useEffect(() => {
    setBlocks(null);
    load();
  }, [load]);

  // Recarga en segundo plano: conserva la selección (de los bloques que sigan) y no interrumpe
  // un diálogo abierto. Un error aquí no se muestra: el siguiente intento lo resuelve.
  const dialogOpen = useRef(false);
  dialogOpen.current = dialog !== null;
  const refresh = useCallback(async () => {
    if (dialogOpen.current || document.visibilityState !== 'visible') return;
    const { data } = await api.GET('/blocks', { params: { query: { date, user_id: userId } } });
    if (!data) return;
    const visible = data.filter((b) => b.status !== 'DISCARDED');
    setBlocks(visible);
    setSelected(
      (current) => new Set([...current].filter((id) => visible.some((b) => b.id === id))),
    );
  }, [date, userId]);

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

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
    return !error;
  }

  const ids = [...selected];
  const pending = (blocks ?? []).filter((b) => b.status === 'PENDING');
  const toSplit = ids.length === 1 ? blocks?.find((b) => b.id === ids[0]) : undefined;

  // Confirmar bloques "Sin clasificar" se permite, pero antes se avisa.
  async function confirmSelected() {
    const warning = unclassifiedWarning(pending.filter((b) => selected.has(b.id)));
    if (warning) {
      const ok = await confirm({
        title: 'Confirmar',
        message: warning,
        action: 'Confirmar de todos modos',
      });
      if (!ok) return;
    }
    run(() => api.POST('/blocks/confirm', { body: { ids } }));
  }

  async function confirmDay() {
    const warning = unclassifiedWarning(pending);
    const ok = await confirm({
      title: 'Confirmar el día',
      message: `Se confirman todos los bloques pendientes del día y ya no se podrán editar.${warning ? ` ${warning}` : ''}`,
      action: warning ? 'Confirmar de todos modos' : 'Confirmar todo el día',
    });
    if (ok && (await run(() => api.POST('/blocks/confirm', { body: { date } }))))
      setDayConfirmed(true);
  }

  const merge = () => run(() => api.POST('/blocks/merge', { body: { ids } }));

  async function discard() {
    const what = ids.length === 1 ? 'el bloque seleccionado' : `los ${ids.length} bloques`;
    const ok = await confirm({
      title: 'Descartar',
      message: `Se descarta ${what} y su tiempo no contará.`,
      action: 'Descartar',
      danger: true,
    });
    if (!ok) return;
    run(async () => {
      for (const id of ids) {
        const { error } = await api.POST('/blocks/{id}/discard', { params: { path: { id } } });
        if (error) return { error };
      }
      return {};
    });
  }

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
  const unclassifiedPending = pending.filter((b) => b.client_id === null).length;

  return (
    <div className="space-y-6">
      <DayHeader
        date={date}
        onDateChange={setDate}
        totalSeconds={summary.totalSeconds}
        workdaySeconds={workdaySeconds}
        unclassified={summary.unclassified}
        actions={
          <div className="flex items-center gap-3">
            {users.length > 1 && (
              <Select
                aria-label="De quién es el día"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="h-8"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.id === me?.id ? `${u.name} (yo)` : u.name}
                  </option>
                ))}
              </Select>
            )}
            {blocks && blocks.length > 0 && (
              <Segmented
                label="Vista de la línea de la jornada"
                items={TIMELINE_MODES}
                value={timelineMode}
                onChange={setTimelineMode}
              />
            )}
          </div>
        }
      />

      {blocks && blocks.length > 0 && (
        <DayTimeline
          date={date}
          userId={userId}
          blocks={blocks}
          workdaySeconds={workdaySeconds}
          mode={timelineMode}
        />
      )}

      {readOnly ? (
        <p className="surface-edge flex min-h-14 items-center rounded-2xl border border-line bg-surface px-4 py-2 text-ink-2 text-sm">
          Estás viendo el día de {users.find((u) => u.id === userId)?.name ?? 'otro usuario'}. Solo
          lectura: cada quien revisa y confirma su propio día.
        </p>
      ) : (
        <SelectionBar
          count={ids.length}
          canMerge={ids.length >= 2}
          canSplit={Boolean(toSplit)}
          canConfirmDay={pending.length > 0}
          onConfirm={confirmSelected}
          onMerge={merge}
          onSplit={() => setDialog('split')}
          onDiscard={discard}
          onManual={() => setDialog('manual')}
          onConfirmDay={confirmDay}
        />
      )}

      {error && <Alert>{error}</Alert>}

      {aiEnabled && !readOnly && unclassifiedPending > 0 && (
        <ContiReviewTip
          count={unclassifiedPending}
          onSuggestAll={() => setSuggestAll((n) => n + 1)}
        />
      )}

      <Reveal loading={blocks === null} message="Estoy juntando tu actividad del día">
        {blocks &&
          (blocks.length === 0 ? (
            <EmptyState
              title="No hay actividad registrada este día"
              hint="Cuando el agente registre actividad, aparecerá aquí para revisarla."
            />
          ) : (
            <BlockTable
              blocks={blocks}
              clients={clients}
              processes={processes}
              readOnly={readOnly}
              suggestAll={suggestAll}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              onPatch={patchBlock}
            />
          ))}
      </Reveal>

      <AnimatePresence>
        {dialog === 'split' && toSplit && (
          <SplitDialog
            key="split"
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
            key="manual"
            date={date}
            clients={clients}
            processes={processes}
            onClose={() => setDialog(null)}
            onSubmit={(body) => run(() => api.POST('/blocks', { body }))}
          />
        )}
      </AnimatePresence>
      {confirmDialog}
      <DayConfirmedToast show={dayConfirmed} onDone={() => setDayConfirmed(false)} />
    </div>
  );
}
