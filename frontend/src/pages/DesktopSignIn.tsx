// /login dentro del agente: no pide la contraseña aquí, porque la sesión es la de la bandeja.
import { commands } from '@agent/bindings';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { desktopStatus } from '../desktop/connect';

export default function DesktopSignIn() {
  const offline = desktopStatus() === 'offline';
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page p-6 text-ink">
      <EmptyState
        title={offline ? 'Sin conexión con el servidor' : 'Inicia sesión en TimeTracker'}
        hint={
          offline
            ? 'Tu actividad se sigue guardando en este equipo y se enviará al volver la conexión.'
            : 'Entra con tu correo y contraseña en el panel de la bandeja, junto al reloj.'
        }
      />
      {offline ? (
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reintentar
        </Button>
      ) : (
        <Button variant="primary" onClick={() => commands.openPanel()}>
          Iniciar sesión
        </Button>
      )}
    </div>
  );
}
