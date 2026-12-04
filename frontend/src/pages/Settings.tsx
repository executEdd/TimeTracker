// Ajustes del despacho: umbral de inactividad del agente (3 a 10 min) y jornada en horas.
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
import { Reveal } from '../components/ui/EmptyState';
import { fast } from '../components/ui/motion';
import PageHeader from '../components/ui/PageHeader';
import { messageOf } from '../lib/errors';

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
    const { data, error } = await api.PUT('/settings', { body: form });
    if (!data) {
      setError(messageOf(error, 'No se pudo guardar'));
      return;
    }
    setForm(data);
    setSaved(true);
  }

  const change = (key: keyof SettingsData) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => f && { ...f, [key]: Number(e.target.value) });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Ajustes" description="Valen para todo el despacho y para el agente" />
      {error && <Alert>{error}</Alert>}
      <Reveal loading={!form && !error} message="Abriendo los ajustes">
        {form && (
          <Card className="max-w-xl">
            <form onSubmit={save} className="space-y-5 p-5">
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
