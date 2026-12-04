// Reportes (spec §7): rentabilidad, actividad top, horas, tiempo no registrado y reprocesos.
// Solo cuentan los bloques confirmados en "Revisión diaria".
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  HoursGroup,
  HoursRow,
  ProfitabilityRow,
  ReportRange,
  ReworkRow,
  TopActivityRow,
  UnregisteredRow,
} from '../api/types';
import { getSession } from '../auth/session';
import AskPanel from '../components/ai/AskPanel';
import { BarList } from '../components/reports/charts';
import ProfitabilityTab from '../components/reports/ProfitabilityTab';
import ReworkTab from '../components/reports/ReworkTab';
import TopActivitiesTab from '../components/reports/TopActivitiesTab';
import UnregisteredTab from '../components/reports/UnregisteredTab';
import Alert from '../components/ui/Alert';
import { Input } from '../components/ui/controls';
import { Reveal } from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import Segmented from '../components/ui/Segmented';
import Tabs from '../components/ui/Tabs';
import { useAiEnabled } from '../lib/ai';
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
  // La rentabilidad usa costos y tarifas: el backend no se la da a los contadores (403).
  const tabs =
    getSession()?.user.role === 'OPERATOR' ? TABS.filter((t) => t.id !== 'profitability') : TABS;
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayInMexico);
  const [tab, setTab] = useState<TabId>(tabs[0].id);
  const [groupBy, setGroupBy] = useState<HoursGroup>('client');
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const aiEnabled = useAiEnabled();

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
    <div className="space-y-6">
      <PageHeader title="Reportes" description="Solo cuentan los bloques confirmados">
        <span className="flex items-center gap-2 text-sm">
          <span className="text-ink-3">Del</span>
          <Input
            type="date"
            aria-label="Desde"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
            className="h-8"
          />
        </span>
        <span className="flex items-center gap-2 text-sm">
          <span className="text-ink-3">al</span>
          <Input
            type="date"
            aria-label="Hasta"
            value={to}
            onChange={(e) => e.target.value && setTo(e.target.value)}
            className="h-8"
          />
        </span>
      </PageHeader>

      {aiEnabled && <AskPanel />}

      <Tabs items={tabs} value={tab} onChange={setTab} />

      {tab === 'hours' && (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-ink-2">Agrupar por</span>
          <Segmented label="Agrupar por" items={GROUPS} value={groupBy} onChange={setGroupBy} />
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      <Reveal loading={!error && !report} message="Estoy sacando las cuentas">
        {report && <ReportView report={report} range={{ from, to }} />}
      </Reveal>
    </div>
  );
}

function ReportView({ report, range }: { report: ReportData; range: ReportRange }) {
  switch (report.tab) {
    case 'profitability':
      return <ProfitabilityTab rows={report.rows} range={range} />;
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
