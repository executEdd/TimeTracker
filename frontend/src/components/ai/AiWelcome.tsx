// "Conecta tu IA": paso opcional de administración la primera vez que entra, si el despacho no tiene.
import { markAiWelcomeSeen } from '../../lib/welcome';
import Aura from '../aura/Aura';
import AiSetup from './AiSetup';

export default function AiWelcome({ userId, onDone }: { userId: string; onDone: () => void }) {
  function done() {
    markAiWelcomeSeen(userId);
    onDone();
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6 text-ink">
      <section className="surface-edge w-full max-w-lg space-y-5 rounded-3xl border border-line bg-surface p-7">
        <div className="flex items-center gap-3">
          <Aura size={96} follow />
          <div>
            <h1 className="font-semibold text-xl tracking-[-0.015em]">Conecta tu IA</h1>
            <p className="text-ink-2 text-sm">
              Es opcional. Conti la usa para sugerir clientes y responder preguntas. Después decides
              en Ajustes si también la usa tu equipo.
            </p>
          </div>
        </div>
        <AiSetup current={null} cancelLabel="Ahora no" onCancel={done} onSaved={done} />
      </section>
    </div>
  );
}
