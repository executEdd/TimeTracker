// Mi perfil (/perfil): la foto y cómo se ve la web para quien entró. No cambia lo que se registra.
import { Check, Palette, Sparkles, UserRound, Wind } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { type ChangeEvent, useRef, useState } from 'react';
import { ROLE_LABELS } from '../auth/roles';
import { getSession } from '../auth/session';
import AvatarCropper from '../components/profile/AvatarCropper';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import { Checkbox } from '../components/ui/controls';
import { cx } from '../components/ui/cx';
import PageHeader from '../components/ui/PageHeader';
import Tile from '../components/ui/Tile';
import { readPhoto, removeAvatar, uploadAvatar, useAvatar } from '../lib/avatar';
import { ACCENTS, changePreferences, usePreferences } from '../lib/preferences';

export default function Profile() {
  const user = getSession()?.user;
  const avatar = useAvatar();
  const preferences = usePreferences();
  const file = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    setError(await action().catch(() => 'Sin conexión con el servidor'));
    setBusy(false);
  }

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    // Se vacía para poder elegir otra vez el mismo archivo.
    e.target.value = '';
    if (!picked) return;
    setError(null);
    readPhoto(picked).then(setPhoto, () =>
      setError('No se pudo leer esa imagen. Prueba con JPG, PNG o WebP'),
    );
  }

  if (!user) return null;
  return (
    <div className="space-y-5">
      <PageHeader title="Mi perfil" description="Tu foto y cómo se ve la app para ti" />
      {error && <Alert>{error}</Alert>}
      <AnimatePresence>
        {photo && (
          <AvatarCropper
            key="foto"
            photo={photo}
            onClose={() => setPhoto(null)}
            onSave={uploadAvatar}
          />
        )}
      </AnimatePresence>
      <div className="grid grid-cols-3 gap-3">
        <Tile
          icon={UserRound}
          title="Foto"
          hint="Opcional. La ven todos en tu despacho"
          className="row-span-2"
        >
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <Avatar name={user.name} image={avatar} className="size-28 text-3xl" />
            <div className="w-full min-w-0">
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-ink-3 text-xs">{user.email}</p>
              <p className="mt-1 text-ink-2 text-xs">{ROLE_LABELS[user.role]}</p>
            </div>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Elegir foto"
              onChange={pick}
              className="hidden"
            />
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={() => file.current?.click()}>
                {avatar ? 'Cambiar' : 'Subir foto'}
              </Button>
              {avatar && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(removeAvatar)}>
                  Quitar
                </Button>
              )}
            </div>
          </div>
        </Tile>

        <Tile
          icon={Palette}
          title="Color de acento"
          hint="En lo que está seleccionado. Conti se queda en dorado"
          className="col-span-2"
        >
          <div className="flex gap-3">
            {ACCENTS.map(({ name, color }) => {
              const on = preferences.accent === color;
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={name}
                  title={name}
                  aria-pressed={on}
                  onClick={() => changePreferences({ accent: color })}
                  style={{ backgroundColor: color }}
                  className={cx(
                    'grid size-9 place-items-center rounded-full text-page transition hover:scale-105 active:scale-95',
                    on && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                  )}
                >
                  {on && <Check size={16} strokeWidth={2.5} />}
                </button>
              );
            })}
          </div>
        </Tile>

        <Tile icon={Wind} title="Animaciones" hint="Quita los deslizamientos entre pantallas">
          <div className="flex items-center gap-2 text-ink-2 text-sm">
            <Checkbox
              switch
              id="reducir"
              checked={preferences.reduceMotion}
              onChange={(e) => changePreferences({ reduceMotion: e.target.checked })}
            />
            <label htmlFor="reducir" className="cursor-pointer">
              Reducir animaciones
            </label>
          </div>
        </Tile>

        <Tile icon={Sparkles} title="Burbuja de Conti" hint="Si tienes activada la IA">
          <div className="flex items-center gap-2 text-ink-2 text-sm">
            <Checkbox
              switch
              id="conti"
              checked={preferences.showConti}
              onChange={(e) => changePreferences({ showConti: e.target.checked })}
            />
            <label htmlFor="conti" className="cursor-pointer">
              Mostrar la burbuja
            </label>
          </div>
        </Tile>
      </div>
    </div>
  );
}
