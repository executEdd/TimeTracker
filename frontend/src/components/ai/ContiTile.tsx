// Conti en Ajustes: qué IA usa el despacho, si la usa todo el equipo y el tope diario. El interruptor y
// el tope se guardan con los demás ajustes; la llave, en su propia ventana.
import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AiConfig, Settings } from '../../api/types';
import { loadAiStatus } from '../../lib/ai';
import { providerOf } from '../../lib/ai-providers';
import Button from '../ui/Button';
import { Checkbox, Input } from '../ui/controls';
import Tile from '../ui/Tile';

interface Props {
  admin: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  config: AiConfig | null;
  onConfig: (config: AiConfig) => void;
  onEdit: () => void;
  className?: string;
}

export default function ContiTile({
  admin,
  settings,
  onChange,
  config,
  onConfig,
  onEdit,
  className,
}: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!admin) return;
    api
      .GET('/ai/config')
      .then(({ data }) => (data ? onConfig(data) : setFailed(true)))
      .catch(() => setFailed(true));
  }, [admin, onConfig]);

  async function remove() {
    const { data } = await api.DELETE('/ai/config');
    if (!data) return setFailed(true);
    onConfig(data);
    await loadAiStatus();
  }

  const provider = providerOf(config?.provider);
  return (
    <Tile
      icon={Sparkles}
      title="Conti, con IA"
      warn={failed}
      hint={
        failed
          ? 'No se pudo consultar o quitar la IA. Recarga la página'
          : 'Las consultas del equipo se cobran a la llave del despacho'
      }
      className={className}
    >
      <div className="space-y-3 text-ink-2 text-sm">
        {admin && (
          <div className="flex h-8 items-center justify-between gap-2">
            <span className="min-w-0 truncate" title={config?.model ?? undefined}>
              {provider ? (
                <>
                  <span className="text-ink">{provider.name}</span> · {config?.model}
                </>
              ) : (
                'Sin conectar'
              )}
            </span>
            <span className="flex shrink-0 gap-1">
              {/* Sin final de llave es la del servidor: no se quita desde aquí. */}
              {config?.last4 && (
                <Button size="sm" variant="ghost" onClick={remove}>
                  Quitar
                </Button>
              )}
              <Button size="sm" onClick={onEdit}>
                {provider ? 'Cambiar' : 'Conectar'}
              </Button>
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Checkbox
            id="ai-shared"
            checked={settings.ai_shared}
            onChange={(e) => onChange({ ai_shared: e.target.checked })}
          />
          <label htmlFor="ai-shared" className="cursor-pointer">
            Todo el equipo puede usarla
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            aria-label="Consultas al día por persona"
            required
            min={1}
            max={1000}
            step={1}
            value={settings.ai_daily_limit}
            onChange={(e) => onChange({ ai_daily_limit: Number(e.target.value) })}
            className="w-20 tabular-nums"
          />
          consultas al día por persona
        </div>
      </div>
    </Tile>
  );
}
