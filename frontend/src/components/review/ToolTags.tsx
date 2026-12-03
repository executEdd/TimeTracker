// Herramientas con las que se trabajó en un bloque (trazabilidad), como etiquetas neutras: el
// nombre ya dice cuál es, el color no añadía nada.
import Badge from '../ui/Badge';

const LABELS: Record<string, string> = {
  'EXCEL.EXE': 'Excel',
  'NOI.exe': 'NOI',
  'COI.exe': 'COI',
  'chrome.exe': 'Chrome',
  'msedge.exe': 'Edge',
  'WhatsApp.exe': 'WhatsApp',
};

export const toolLabel = (name: string) => LABELS[name] ?? name;

export default function ToolTags({ tools }: { tools: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {tools.map((t) => (
        <Badge key={t}>{toolLabel(t)}</Badge>
      ))}
    </span>
  );
}
