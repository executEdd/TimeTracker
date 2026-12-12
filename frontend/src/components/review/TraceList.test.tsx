import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { ActivityEvent } from '../../api/types';
import TraceList from './TraceList';

it('muestra primero lo más reciente', () => {
  const event = (hour: string, process_name: string) =>
    ({
      event_id: hour,
      kind: 'window' as const,
      started_at: `2026-12-12T${hour}:00:00Z`,
      ended_at: `2026-12-12T${hour}:05:00Z`,
      window: { process_name },
    }) as ActivityEvent;
  const html = renderToString(
    <TraceList events={[event('15', 'primero'), event('22', 'ultimo'), event('18', 'medio')]} />,
  );
  expect(html.match(/primero|medio|ultimo/g)).toEqual(['ultimo', 'medio', 'primero']);
});
