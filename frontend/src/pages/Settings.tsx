// Ajustes del despacho: horario en que captura el agente, umbral de inactividad (3 a 10 min),
// jornada en horas, días que se conserva el detalle y datos del aviso de privacidad.
import { Check } from 'lucide-react';
import { m } from 'motion/react';
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Settings as SettingsData } from '../api/types';
import { getSession, isAdmin } from '../auth/session';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input } from '../components/ui/controls';
import { cx } from '../components/ui/cx';
import { Reveal } from '../components/ui/EmptyState';
import { fast } from '../components/ui/motion';
import PageHeader from '../components/ui/PageHeader';
import { messageOf } from '../lib/errors';

type NumberKey = 'idle_threshold_minutes' | 'workday_hours' | 'retention_days';

const NOTICE_FIELDS = [
  { key: 'firm_name', label: 'Nombre del despacho', type: 'text', maxLength: 200 },
  { key: 'address', label: 'Domicilio', type: 'text', maxLength: 300 },
  { key: 'contact_email', label: 'Correo de contacto', type: 'email', maxLength: 254 },
  {
    key: 'full_notice_url',
    label: 'Enlace al aviso integral (opcional)',
    type: 'url',
    maxLength: 500,
  },
] as const;

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function Settings() {
  const [form, setForm] = useState<SettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Solo Administrador y Superusuario los cambian (el backend rechaza a los demás).
  const admin = isAdmin(getSession()?.user);

  useEffect(() => {
    api.GET('/settings').then(({ data }) => {
      if (data) setForm(data);
      else setError('No se pudieron cargar los ajustes');
    });
  }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setSaved(false);
    if (form.capture_schedule.days.length === 0) {
      setError('Elige al menos un día de captura');
      return;
    }
    const { data, error } = await api.PUT('/settings', { body: form });
    if (!data) {
      setError(messageOf(error, 'No se pudo guardar'));
      return;
    }
    setForm(data);
    setSaved(true);
  }

  const change = (key: NumberKey) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => f && { ...f, [key]: Number(e.target.value) });
  };

  const changeNotice = (patch: Partial<SettingsData['privacy_notice']>) => {
    setSaved(false);
    setForm((f) => f && { ...f, privacy_notice: { ...f.privacy_notice, ...patch } });
  };

  const changeSchedule = (patch: Partial<SettingsData['capture_schedule']>) => {
    setSaved(false);
    setForm((f) => f && { ...f, capture_schedule: { ...f.capture_schedule, ...patch } });
  };

  const toggleDay = (day: number) => {
    const days = form?.capture_schedule.days ?? [];
    changeSchedule({
      days: days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
    });
  };

  const notice = form?.privacy_notice;
  const noticeReady = !!(notice?.firm_name && notice.address && notice.contact_email);

  return (
    <div className="space-y-6">
      <PageHeader title="Ajustes" description="Valen para todo el despacho y para el agente" />
      {error && <Alert>{error}</Alert>}
      <Reveal loading={!form && !error} message="Abriendo los ajustes">
        {form && (
          <Card className="max-w-xl">
            <form onSubmit={save} className="space-y-5 p-5">
              <fieldset disabled={!admin} className="space-y-3">
                <legend className="text-ink-2 text-xs">Horario de captura</legend>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((label, i) => {
                    const on = form.capture_schedule.days.includes(i + 1);
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleDay(i + 1)}
                        className={cx(
                          'h-9 w-12 rounded-lg border text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                          on
                            ? 'border-accent/60 bg-raised text-ink'
                            : 'border-line text-ink-3 hover:border-line-strong',
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-3">
                  <Field label="Desde">
                    <Input
                      type="time"
                      required
                      value={form.capture_schedule.start}
                      onChange={(e) => changeSchedule({ start: e.target.value })}
                      className="w-32 tabular-nums"
                    />
                  </Field>
                  <Field label="Hasta">
                    <Input
                      type="time"
                      required
                      value={form.capture_schedule.end}
                      onChange={(e) => changeSchedule({ end: e.target.value })}
                      className="w-32 tabular-nums"
                    />
                  </Field>
                </div>
                <p className="text-ink-3 text-xs">
                  Hora de Ciudad de México. Fuera de este horario el agente no registra ventanas;
                  las reuniones y las actividades manuales se pueden registrar siempre. Para
                  terminar a medianoche, pon 12:00 a. m. (00:00) en “Hasta”.
                </p>
              </fieldset>
              <Field
                label="Umbral de inactividad (minutos)"
                hint="De 3 a 10. Pasado este tiempo sin actividad, el agente pregunta qué hacer con él"
              >
                <Input
                  type="number"
                  required
                  min={3}
                  max={10}
                  step={1}
                  value={form.idle_threshold_minutes}
                  onChange={change('idle_threshold_minutes')}
                  disabled={!admin}
                  className="w-28 tabular-nums"
                />
              </Field>
              <Field
                label="Jornada (horas)"
                hint="Contra ella se mide el tiempo no registrado de cada día"
              >
                <Input
                  type="number"
                  required
                  min={1}
                  max={12}
                  step={0.5}
                  value={form.workday_hours}
                  onChange={change('workday_hours')}
                  disabled={!admin}
                  className="w-28 tabular-nums"
                />
              </Field>
              <Field
                label="Conservar el detalle (días)"
                hint="De 30 a 1825. Después se borran solos, sin poder recuperarlos, los títulos, rutas, páginas y notas de la actividad. Las horas por cliente y actividad se conservan"
              >
                <Input
                  type="number"
                  required
                  min={30}
                  max={1825}
                  step={1}
                  value={form.retention_days}
                  onChange={change('retention_days')}
                  disabled={!admin}
                  className="w-28 tabular-nums"
                />
              </Field>
              <fieldset disabled={!admin} className="space-y-3 border-line border-t pt-5">
                <legend className="sr-only">Aviso de privacidad</legend>
                <p className="text-sm">Aviso de privacidad</p>
                <p className={cx('text-xs', noticeReady ? 'text-ink-3' : 'text-warn')}>
                  {noticeReady
                    ? 'Cada usuario lo acepta al entrar. Si cambias estos datos, tendrán que aceptarlo otra vez y el agente no registra hasta que lo hagan.'
                    : 'Faltan datos: mientras no estén el nombre, el domicilio y el correo, los agentes no registran nada.'}
                </p>
                {NOTICE_FIELDS.map(({ key, label, type, maxLength }) => (
                  <Field key={key} label={label}>
                    <Input
                      type={type}
                      maxLength={maxLength}
                      value={form.privacy_notice[key]}
                      onChange={(e) => changeNotice({ [key]: e.target.value })}
                    />
                  </Field>
                ))}
              </fieldset>
              <div className="flex items-center justify-end gap-3 border-line border-t pt-5">
                {saved && (
                  <m.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={fast}
                    className="flex items-center gap-1.5 text-positive text-sm"
                  >
                    <Check size={16} strokeWidth={1.75} />
                    Guardado
                  </m.span>
                )}
                {admin ? (
                  <Button type="submit" variant="primary">
                    Guardar
                  </Button>
                ) : (
                  <span className="text-ink-3 text-sm">
                    Solo consulta: los ajustes los cambia administración
                  </span>
                )}
              </div>
            </form>
          </Card>
        )}
      </Reveal>
    </div>
  );
}
