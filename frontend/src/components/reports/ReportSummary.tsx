// Lo de arriba de los reportes: las cifras del periodo comparadas con el periodo anterior y las
// alertas ("Para revisar"). Todo lo calcula el backend con reglas fijas, sin IA. El dinero solo lo
// ven ADMIN y SUPERUSER: a los demás el backend se lo manda en null y aquí no se muestra.
import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReportAlert, ReportSummary as Summary } from '../../api/types';
import { rangeLabel } from '../../lib/periods';
import { formatHM } from '../../lib/time';
import { cx } from '../ui/cx';
import Stat from '../ui/Stat';
import { formatMoney } from './charts';

type Tone = 'positive' | 'negative';

/**
 * La comparación con el periodo anterior: "▲ 12 %" o "▼ $1,200". `upIsGood` dice si subir es
 * bueno (verde), malo (rojo) o ninguna de las dos (null, sin color).
 */
export function change(
  now: number,
  before: number,
  format: 'percent' | ((n: number) => string),
  upIsGood: boolean | null,
): { text: string; tone?: Tone } {
  const diff = now - before;
  if (Math.abs(diff) < 0.005) return { text: 'Igual que antes' };
  const arrow = diff > 0 ? '▲' : '▼';
  const tone: Tone | undefined =
    upIsGood === null ? undefined : diff > 0 === upIsGood ? 'positive' : 'negative';
  if (format === 'percent') {
    if (before === 0) return { text: `${arrow} antes en cero`, tone };
    return { text: `${arrow} ${Math.round((Math.abs(diff) / Math.abs(before)) * 100)} %`, tone };
  }
  return { text: `${arrow} ${format(Math.abs(diff))}`, tone };
}

const share = (registered: number | null, workday: number | null) =>
  registered === null || !workday ? null : (registered / workday) * 100;

export default function ReportSummary({ summary }: { summary: Summary }) {
  const { current: now, previous: before } = summary;
  const nowShare = share(now.registered_seconds, now.workday_seconds);
  const beforeShare = share(before.registered_seconds, before.workday_seconds);
  const showMoney = now.revenue !== null && now.cost !== null && now.margin !== null;

  const hours = change(now.seconds, before.seconds, 'percent', null);
  const workday =
    nowShare !== null && beforeShare !== null
      ? change(nowShare, beforeShare, (n) => `${Math.round(n)} pts`, true)
      : null;
  const rework = change(now.rework_count, before.rework_count, (n) => String(n), false);

  return (
    <section aria-label="Resumen del periodo" className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat
          label="Horas confirmadas"
          value={formatHM(now.seconds)}
          detail={hours.text}
          detailTone={hours.tone}
        />
        <Stat
          label="Jornada registrada"
          value={nowShare === null ? '—' : `${Math.round(nowShare)} %`}
          detail={nowShare === null ? 'Aún no termina ningún día' : workday?.text}
          detailTone={workday?.tone}
        />
        <Stat
          label="Reprocesos"
          value={String(now.rework_count)}
          detail={rework.text}
          detailTone={rework.tone}
        />
        {showMoney && (
          <>
            <MoneyStat label="Ingreso" now={now.revenue} before={before.revenue} upIsGood />
            <MoneyStat label="Costo" now={now.cost} before={before.cost} upIsGood={false} />
            <MoneyStat label="Margen" now={now.margin} before={before.margin} upIsGood signed />
          </>
        )}
      </div>
      <p className="text-ink-3 text-xs">
        ▲ ▼ comparado con el periodo del{' '}
        {rangeLabel({ from: summary.previous_from, to: summary.previous_to })}. Las horas y los
        reprocesos cuentan solo bloques confirmados; la jornada, los días hábiles ya terminados.
      </p>
      <Alerts alerts={summary.alerts} />
    </section>
  );
}

function MoneyStat({
  label,
  now,
  before,
  upIsGood,
  signed,
}: {
  label: string;
  now: number | null;
  before: number | null;
  upIsGood: boolean;
  signed?: boolean;
}) {
  if (now === null) return null;
  const delta = change(now, before ?? 0, formatMoney, upIsGood);
  return (
    <Stat
      label={label}
      value={formatMoney(now)}
      tone={signed ? (now < 0 ? 'negative' : 'positive') : undefined}
      detail={delta.text}
      detailTone={delta.tone}
    />
  );
}

function Alerts({ alerts }: { alerts: ReportAlert[] }) {
  if (alerts.length === 0) {
    return (
      <p className="flex items-center gap-2 text-positive text-sm">
        <CircleCheck size={16} strokeWidth={1.75} aria-hidden />
        Nada que revisar en este periodo.
      </p>
    );
  }
  return (
    <div className="surface-edge rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-semibold text-sm">Para revisar</h2>
      <ul className="mt-3 space-y-2">
        {alerts.map((a) => {
          const high = a.severity === 'high';
          const Icon = high ? CircleAlert : TriangleAlert;
          return (
            <li
              key={`${a.kind}-${a.client_id ?? a.user_id}`}
              data-severity={a.severity}
              className="flex items-start gap-2 text-sm"
            >
              <Icon
                size={16}
                strokeWidth={1.75}
                className={cx('mt-0.5 shrink-0', high ? 'text-negative' : 'text-warn')}
                aria-label={high ? 'Importante' : 'Aviso'}
              />
              <span className="text-ink-2">{a.message}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
