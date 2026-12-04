// Texto de una respuesta de la IA: párrafos y viñetas, como texto plano (nunca HTML).
import { paragraphsOf } from '../../lib/ai';

export default function AiText({ text }: { text: string }) {
  const parts = paragraphsOf(text);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {parts.map((p, i) =>
        p.bullet ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: las líneas no cambian de lugar
          <p key={i} className="flex gap-2">
            <span aria-hidden className="text-ink-3">
              •
            </span>
            <span>{p.text}</span>
          </p>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: las líneas no cambian de lugar
          <p key={i}>{p.text}</p>
        ),
      )}
    </div>
  );
}
