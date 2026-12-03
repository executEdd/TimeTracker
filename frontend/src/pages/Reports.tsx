// Reportes (spec §7): rentabilidad, actividad top, horas, tiempo no registrado y reprocesos.
// Solo cuentan los bloques confirmados en "Revisión diaria".
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  HoursGroup,
  HoursRow,
  ProfitabilityRow,
  ReworkRow,
  TopActivityRow,
  UnregisteredRow,
} from '../api/provisional';
import { BarList } from '../components/reports/charts';
import ProfitabilityTab from '../components/reports/ProfitabilityTab';
import ReworkTab from '../components/reports/ReworkTab';
import TopActivitiesTab from '../components/reports/TopActivitiesTab';
import UnregisteredTab from '../components/reports/UnregisteredTab';
import { todayInMexico } from '../lib/time';

const TABS = [
  { id: 'profitability', label: 'Rentabilidad' },
  { id: 'top', label: 'Actividad top' },
  { id: 'hours', label: 'Horas' },
  { id: 'unregistered', label: 'Tiempo no registrado' },
  { id: 'rework', label: 'Reprocesos' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const GROUPS: { id: HoursGroup; label: string }[] = [
  { id: 'client', label: 'Cliente' },
  { id: 'process', label: 'Actividad' },
  { id: 'user', label: 'Contador' },
];

type ReportData =
  | { tab: 'profitability'; rows: ProfitabilityRow[] }
  | { tab: 'top'; rows: TopActivityRow[] }
  | { tab: 'hours'; rows: HoursRow[] }
  | { tab: 'unregistered'; rows: UnregisteredRow[] }
  | { tab: 'rework'; rows: ReworkRow[] };

// Del día 1 del mes en curso a hoy.
const monthStart = () => `${todayInMexico().slice(0, 8)}01`;

async function fetchReport(tab: TabId, from: string, to: string, groupBy: HoursGroup) {
  const query = { from, to };
  switch (tab) {
    case 'profitability': {
      const { data, error } = await api.GET('/reports/profitability', { params: { query } });
      return { data: data && { tab, rows: data }, error };
    }
    case 'top': {
      const { data, error } = await api.GET('/reports/top-activities', { params: { query } });
      return { data: data && { tab, rows: data }, error };
    }
    case 'hours': {
      const { data, error } = await api.GET('/reports/hours', {
        params: { query: { ...query, group_by: groupBy } },
      });
      return { data: data && { tab, rows: data }, error };
    }
    case 'unregistered': {
      const { data, error } = await api.GET('/reports/unregistered', { params: { query } });
      return { data: data && { tab, rows: data }, error };
    }
    case 'rework': {
      const { data, error } = await api.GET('/reports/rework', { params: { query } });
      return { data: data && { tab, rows: data }, error };
    }
  }
}

export default function Reports() {
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayInMexico);
  const [tab, setTab] = useState<TabId>('profitability');
  const [groupBy, setGroupBy] = useState<HoursGroup>('client');
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setReport(null);
    setError(null);
    if (from > to) {
      setError('La fecha inicial es posterior a la final');
      return;
    }
    fetchReport(tab, from, to, groupBy).then(({ data, error }) => {
      if (!current) return;
      if (error || !data) setError('No se pudo cargar el reporte');
      else setReport(data as ReportData);
    });
    return () => {
      current = false;
    };
  }, [tab, from, to, groupBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl font-semibold">Reportes</h1>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-1">
            <span className="text-gray-600">Del</span>
            <input
              type="date"
              value={from}
              onChange={(e) => e.target.value && setFrom(e.target.value)}
              className="rounded border px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-gray-600">al</span>
            <input
              type="date"
              value={to}
              onChange={(e) => e.target.value && setTo(e.target.value)}
              className="rounded border px-2 py-1"
            />
          </label>
        </div>
      </div>

      <div role="tablist" className="flex gap-1 border-b">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === t.id
                ? 'border-gray-900 font-semibold text-gray-900'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'hours' && (
        <div className="flex gap-1 text-sm">
          <span className="mr-1 self-center text-gray-600">Agrupar por</span>
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={groupBy === g.id}
              onClick={() => setGroupBy(g.id)}
              className={`rounded px-3 py-1 ${
                groupBy === g.id ? 'bg-gray-900 text-white' : 'border bg-white text-gray-700'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}

      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!error && !report && <p className="text-sm text-gray-500">Cargando…</p>}
      {report && <ReportView report={report} />}
    </div>
  );
}

function ReportView({ report }: { report: ReportData }) {
  switch (report.tab) {
    case 'profitability':
      return <ProfitabilityTab rows={report.rows} />;
    case 'top':
      return <TopActivitiesTab rows={report.rows} />;
    case 'hours':
      return (
        <BarList
          items={report.rows.map((r) => ({ id: r.id, label: r.name, seconds: r.seconds }))}
        />
      );
    case 'unregistered':
      return <UnregisteredTab rows={report.rows} />;
    case 'rework':
      return <ReworkTab rows={report.rows} />;
  }
}
