// Ajustes del despacho: horario en que captura el agente, umbral de inactividad (1 a 10 min),
// jornada en horas, días que se conserva el detalle, datos del aviso de privacidad y la IA de Conti.
import { CalendarClock, Check, Clock, Moon, ShieldCheck, Trash2 } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { AiConfig, Settings as SettingsData } from '../api/types';
import { getSession, isAdmin } from '../auth/session';
import AiSetup from '../components/ai/AiSetup';
import ContiTile from '../components/ai/ContiTile';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { Field, Input, Select } from '../components/ui/controls';
import { cx } from '../components/ui/cx';
import { Reveal } from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { fast } from '../components/ui/motion';
import PageHeader from '../components/ui/PageHeader';
import Tile from '../components/ui/Tile';
import { messageOf } from '../lib/errors';

type NumberKey = 'idle_threshold_minutes' | 'workday_hours' | 'retention_days';

const NOTICE_FIELDS = [
  { key: 'firm_name', label: 'Nombre del despacho', type: 'text', maxLength: 200 },
  { key: 'address', label: 'Domicilio', type: 'text', maxLength: 300 },
  { key: 'contact_email', label: 'Correo de contacto', type: 'email', maxLength: 254 },
  {
    key: 'full_notice_url',
    label: 'Aviso integral (enlace)',
    type: 'url',
    maxLength: 500,
  },
] as const;

const IDLE_MINUTES = Array.from({ length: 10 }, (_, i) => i + 1);

const DAYS = [
  { short: 'L', name: 'Lunes' },
  { short: 'M', name: 'Martes' },
  { short: 'X', name: 'Miércoles' },
  { short: 'J', name: 'Jueves' },
  { short: 'V', name: 'Viernes' },
  { short: 'S', name: 'Sábado' },
  { short: 'D', name: 'Domingo' },
];

const FORM_ID = 'ajustes';

export default function Settings() {
  const [form, setForm] = useState<SettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [ai, setAi] = useState<AiConfig | null>(null);
  const [editingAi, setEditingAi] = useState(false);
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

  const changeSettings = (patch: Partial<SettingsData>) => {
    setSaved(false);
    setForm((f) => f && { ...f, ...patch });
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
    <div className="space-y-4">
      <PageHeader title="Ajustes" description="Valen para todo el despacho y para el agente">
        {saved && (
          <m.span
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={fast}
            className="flex items-center gap-1.5 px-2 text-positive text-sm"
          >
            <Check size={16} strokeWidth={1.75} />
            Guardado
          </m.span>
        )}
        {admin ? (
          <Button type="submit" form={FORM_ID} variant="primary" disabled={!form}>
            Guardar
          </Button>
        ) : (
          <span className="text-ink-3 text-sm">Solo los cambia administración</span>
        )}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      <Reveal loading={!form && !error} message="Abriendo los ajustes">
        {form && (
          <form id={FORM_ID} onSubmit={save}>
            {/* Bento: todo cabe en la ventana más chica del agente (1024 × 640), sin desplazarse. */}
            <fieldset disabled={!admin} className="grid grid-cols-6 gap-2.5">
              <Tile
                icon={CalendarClock}
                title="Horario de captura"
                hint="Hora de Ciudad de México. Reuniones y actividades manuales, a cualquier hora"
                className="col-span-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-1">
                    {DAYS.map(({ short, name }, i) => {
                      const on = form.capture_schedule.days.includes(i + 1);
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-label={name}
                          title={name}
                          aria-pressed={on}
                          onClick={() => toggleDay(i + 1)}
                          className={cx(
                            'size-8 select-none rounded-full border text-sm transition enabled:active:scale-[0.92] disabled:cursor-not-allowed disabled:opacity-50',
                            on
                              ? 'border-accent/60 bg-raised text-ink'
                              : 'border-line text-ink-3 hover:border-line-strong',
                          )}
                        >
                          {short}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 text-ink-3 text-sm">
                    <Input
                      type="time"
                      required
                      aria-label="Desde"
                      value={form.capture_schedule.start}
                      onChange={(e) => changeSchedule({ start: e.target.value })}
                      className="px-2 tabular-nums"
                    />
                    a
                    <Input
                      type="time"
                      required
                      aria-label="Hasta"
                      title="Para terminar a medianoche, pon 12:00 a. m. (00:00)"
                      value={form.capture_schedule.end}
                      onChange={(e) => changeSchedule({ end: e.target.value })}
                      className="px-2 tabular-nums"
                    />
                  </div>
                </div>
              </Tile>

              <Tile
                icon={ShieldCheck}
                title="Aviso de privacidad"
                warn={!noticeReady}
                hint={
                  noticeReady
                    ? 'Si los cambias, todos deben aceptarlo otra vez'
                    : 'Faltan datos: los agentes no registran nada'
                }
                className="col-span-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  {NOTICE_FIELDS.map(({ key, label, type, maxLength }) => (
                    <Field key={key} label={label}>
                      <Input
                        type={type}
                        maxLength={maxLength}
                        value={form.privacy_notice[key]}
                        onChange={(e) => changeNotice({ [key]: e.target.value })}
                        className="w-full"
                      />
                    </Field>
                  ))}
                </div>
              </Tile>

              <ContiTile
                admin={admin}
                settings={form}
                onChange={changeSettings}
                config={ai}
                onConfig={setAi}
                onEdit={() => setEditingAi(true)}
                className="col-span-3"
              />

              <Tile
                icon={Moon}
                title="Inactividad"
                className="col-span-2"
                hint="El agente pregunta al volver"
              >
                <Amount unit={form.idle_threshold_minutes === 1 ? 'minuto' : 'minutos'}>
                  <Select
                    aria-label="Minutos de inactividad"
                    value={form.idle_threshold_minutes}
                    onChange={change('idle_threshold_minutes')}
                    className="w-20 tabular-nums"
                  >
                    {IDLE_MINUTES.map((minutes) => (
                      <option key={minutes}>{minutes}</option>
                    ))}
                  </Select>
                </Amount>
              </Tile>

              <Tile
                icon={Clock}
                title="Jornada"
                className="col-span-2"
                hint="Para medir el tiempo no registrado"
              >
                <Amount unit="horas al día">
                  <Input
                    type="number"
                    aria-label="Horas de la jornada"
                    required
                    min={1}
                    max={12}
                    step={0.5}
                    value={form.workday_hours}
                    onChange={change('workday_hours')}
                    className="w-20 tabular-nums"
                  />
                </Amount>
              </Tile>

              <Tile
                icon={Trash2}
                title="Borrar el detalle"
                className="col-span-2"
                hint="Las horas se conservan"
              >
                <Amount unit="días después">
                  <Input
                    type="number"
                    aria-label="Días que se conserva el detalle"
                    required
                    min={30}
                    max={1825}
                    step={1}
                    value={form.retention_days}
                    onChange={change('retention_days')}
                    className="w-20 tabular-nums"
                  />
                </Amount>
              </Tile>
            </fieldset>
          </form>
        )}
      </Reveal>
      {/* Fuera del formulario de los ajustes: tiene el suyo. */}
      <AnimatePresence>
        {editingAi && (
          <Modal key="ai" title="IA del despacho" onClose={() => setEditingAi(false)}>
            <AiSetup
              current={ai}
              cancelLabel="Cancelar"
              onCancel={() => setEditingAi(false)}
              onSaved={(config) => {
                setAi(config);
                setEditingAi(false);
              }}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

function Amount({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-ink-2 text-sm">
      {children}
      {unit}
    </div>
  );
}
