// Ajustar la foto de perfil antes de subirla: se mueve arrastrando (o con las flechas) y se acerca con
// la rueda o el control. Se dibuja en un canvas porque la CSP del agente no deja usar `blob:`.
import { Minus, Plus } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import { cropToDataUrl, drawCrop } from '../../lib/avatar';
import { CENTERED, keepInside, MAX_ZOOM, zoomTo } from '../../lib/crop';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Modal, { ModalActions } from '../ui/Modal';

interface Props {
  photo: ImageBitmap;
  onClose: () => void;
  /** Sube la foto recortada y devuelve el error, si hay. */
  onSave: (image: string) => Promise<string | null>;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.04, 0],
  ArrowRight: [0.04, 0],
  ArrowUp: [0, -0.04],
  ArrowDown: [0, 0.04],
};

export default function AvatarCropper({ photo, onClose, onSave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [crop, setCrop] = useState(CENTERED);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canvas.current) drawCrop(canvas.current, photo, crop);
  }, [photo, crop]);

  // React escucha la rueda en modo pasivo y ahí no se puede evitar que se desplace la página.
  useEffect(() => {
    const element = canvas.current;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setCrop((c) => zoomTo(c, c.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), photo));
    };
    element?.addEventListener('wheel', onWheel, { passive: false });
    return () => element?.removeEventListener('wheel', onWheel);
  }, [photo]);

  const move = (x: number, y: number) =>
    setCrop((c) => keepInside({ ...c, x: c.x + x, y: c.y + y }, photo));

  function drag(e: PointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const size = e.currentTarget.clientWidth;
    move((e.clientX - last.current.x) / size, (e.clientY - last.current.y) / size);
    last.current = { x: e.clientX, y: e.clientY };
  }

  function onKey(e: KeyboardEvent) {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    move(...step);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const failure = await onSave(cropToDataUrl(photo, crop)).catch(
      () => 'Sin conexión con el servidor',
    );
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  }

  return (
    <Modal title="Ajusta tu foto" size="sm" onClose={onClose}>
      <div className="space-y-4">
        <div className="relative mx-auto size-64 overflow-hidden rounded-2xl">
          <canvas
            ref={canvas}
            width={512}
            height={512}
            role="img"
            aria-label="Tu foto. Arrástrala o usa las flechas para moverla"
            tabIndex={0}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              last.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={drag}
            onPointerUp={() => {
              last.current = null;
            }}
            onPointerCancel={() => {
              last.current = null;
            }}
            className="size-full cursor-grab touch-none active:cursor-grabbing"
          />
          {/* Oscurece lo que queda fuera del círculo. */}
          <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_#000000a6] ring-1 ring-white/50" />
        </div>
        <div className="flex items-center gap-3 text-ink-3">
          <Minus size={16} aria-hidden />
          <input
            type="range"
            aria-label="Acercar o alejar"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={crop.zoom}
            onChange={(e) => setCrop(zoomTo(crop, Number(e.target.value), photo))}
            className="min-w-0 flex-1 accent-accent"
          />
          <Plus size={16} aria-hidden />
        </div>
        <p className="text-center text-ink-3 text-xs">
          Arrastra para mover y usa la rueda para acercar
        </p>
        {error && <Alert>{error}</Alert>}
        <ModalActions>
          <Button variant="ghost" className="mr-auto" onClick={() => setCrop(CENTERED)}>
            Centrar
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  );
}
