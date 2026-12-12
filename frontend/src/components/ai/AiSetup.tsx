// Conectar la IA del despacho (decisión 016), en dos pasos: proveedor y llave, y luego el modelo. Al
// guardar, el backend hace una prueba real. Lo usan Ajustes y el paso de bienvenida de administración.
import { type FormEvent, useId, useState } from 'react';
import { api } from '../../api/client';
import type { AiConfig, AiProviderId } from '../../api/types';
import { loadAiStatus } from '../../lib/ai';
import { AI_PROVIDERS, providerOf } from '../../lib/ai-providers';
import { messageOf } from '../../lib/errors';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import { Field, Input } from '../ui/controls';
import Segmented from '../ui/Segmented';

interface Props {
  current: AiConfig | null;
  onSaved: (config: AiConfig) => void;
  cancelLabel: string;
  onCancel: () => void;
}

/** La validación del backend manda una lista de mensajes. */
const textOf = (error: unknown, fallback: string) => {
  const message: unknown = messageOf(error, fallback);
  return String(Array.isArray(message) ? message[0] : message);
};
const OFFLINE = 'Sin conexión con el servidor';

export default function AiSetup({ current, onSaved, cancelLabel, onCancel }: Props) {
  const [provider, setProvider] = useState<AiProviderId>(current?.provider ?? 'anthropic');
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[] | null>(null);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();

  const info = providerOf(provider) ?? AI_PROVIDERS[0];
  // Con la llave ya guardada se puede cambiar solo el modelo.
  const savedKey = current?.provider === provider ? current.last4 : null;
  const body = { provider, ...(key ? { key } : {}) };

  function restart() {
    setModels(null);
    setModel('');
    setError(null);
  }

  async function findModels() {
    const { data, error } = await api.POST('/ai/config/models', { body });
    if (!data) return setError(textOf(error, 'No se pudo conectar'));
    setModels(data.models);
    setModel((savedKey && current?.model) || data.suggested || '');
  }

  async function save() {
    const { data, error } = await api.PUT('/ai/config', { body: { ...body, model } });
    if (!data) return setError(textOf(error, 'No se pudo guardar'));
    await loadAiStatus();
    onSaved(data);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    await (models ? save() : findModels()).catch(() => setError(OFFLINE));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Segmented
          label="Proveedor de IA"
          items={AI_PROVIDERS.map(({ id, name }) => ({ id, label: name }))}
          value={provider}
          onChange={(id) => {
            setProvider(id);
            setKey('');
            restart();
          }}
        />
      </div>
      <Field label="Llave de la API">
        <Input
          // No es de tipo contraseña: el navegador rellenaría aquí la de TimeTracker. Los puntos los
          // pone el estilo, y solo con algo escrito, para que se lea el texto de ejemplo.
          type="text"
          name="ai-api-key"
          autoComplete="off"
          spellCheck={false}
          className={key ? '[-webkit-text-security:disc]' : undefined}
          required={!savedKey}
          placeholder={savedKey ? `Guardada: ••••${savedKey}` : 'Pégala aquí'}
          value={key}
          onChange={(e) => {
            setKey(e.target.value.trim());
            restart();
          }}
        />
      </Field>
      {models && (
        <Field label="Modelo" hint="Sugerimos uno económico. Escribe para buscar otro">
          <Input
            required
            list={listId}
            value={model}
            onChange={(e) => setModel(e.target.value.trim())}
            className="font-mono"
          />
          <datalist id={listId}>
            {models.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </Field>
      )}
      <p className="text-ink-3 text-xs leading-relaxed">
        <a href={info.keysUrl} target="_blank" rel="noreferrer" className="text-accent">
          Conseguir una llave
        </a>
        . El uso se cobra a esa cuenta: pon ahí un límite de gasto. Conti manda títulos de ventana,
        nombres de clientes y cifras de los reportes a {info.company}; tu aviso de privacidad debe
        decirlo. {info.warning}
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {models ? (busy ? 'Probando…' : 'Probar y guardar') : busy ? 'Conectando…' : 'Continuar'}
        </Button>
      </div>
    </form>
  );
}
