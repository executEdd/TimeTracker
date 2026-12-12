// /login dentro del agente cuando hay sesión pero el servidor no responde.
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';

export default function DesktopOffline() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page p-6 text-ink">
      <EmptyState
        title="Sin conexión con el servidor"
        hint="Tu actividad se sigue guardando en este equipo y se enviará al volver la conexión."
      />
      <Button variant="primary" onClick={() => window.location.reload()}>
        Reintentar
      </Button>
    </div>
  );
}
