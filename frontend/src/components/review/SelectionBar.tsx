// Barra de acciones de la revisión. Sin selección: actividad manual y confirmar todo el día. Con
// bloques seleccionados: cuántos y qué hacer con ellos. El contenido se cruza al cambiar. Es una capa
// de material que se queda arriba al desplazarse: las acciones siguen a la mano con la tabla abajo.
import { Check, Combine, Plus, Split, Trash2 } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import Button from '../ui/Button';
import { fast } from '../ui/motion';

interface Props {
  count: number;
  canMerge: boolean;
  canSplit: boolean;
  canConfirmDay: boolean;
  onConfirm: () => void;
  onMerge: () => void;
  onSplit: () => void;
  onDiscard: () => void;
  onManual: () => void;
  onConfirmDay: () => void;
}

export default function SelectionBar(p: Props) {
  return (
    <div className="material sticky top-3 z-10 grid min-h-14 items-center rounded-2xl border border-line px-4 py-2">
      <AnimatePresence initial={false} mode="popLayout">
        {p.count > 0 ? (
          <m.div
            key="selection"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={fast}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="mr-2 flex items-center gap-2 text-sm">
              <span className="size-1.5 rounded-full bg-accent" />
              {p.count} {p.count === 1 ? 'seleccionado' : 'seleccionados'}
            </span>
            <Button size="sm" variant="primary" icon={Check} onClick={p.onConfirm}>
              Confirmar
            </Button>
            <Button size="sm" icon={Combine} onClick={p.onMerge} disabled={!p.canMerge}>
              Unir
            </Button>
            <Button size="sm" icon={Split} onClick={p.onSplit} disabled={!p.canSplit}>
              Dividir
            </Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={p.onDiscard}>
              Descartar
            </Button>
          </m.div>
        ) : (
          <m.div
            key="idle"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={fast}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span className="text-ink-3 text-sm">
              Selecciona bloques para confirmarlos, unirlos o dividirlos
            </span>
            <div className="flex gap-2">
              <Button size="sm" icon={Plus} onClick={p.onManual}>
                Actividad manual
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={Check}
                onClick={p.onConfirmDay}
                disabled={!p.canConfirmDay}
              >
                Confirmar todo el día
              </Button>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
