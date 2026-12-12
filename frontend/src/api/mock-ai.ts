// Simulación de la IA (decisión 010) para trabajar sin backend (VITE_MOCK=1): respuestas fijas
// con los clientes del seed, para ver los botones y los textos sin gastar en la API. Como en el
// backend, la explicación de la rentabilidad solo es para ADMIN y SUPERUSER.
import type { Middleware } from 'openapi-fetch';
import { canSeeProfitability } from '../auth/session';
import { mockUsers } from './mock';
import type { AiConfig } from './types';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let config: AiConfig = { provider: 'anthropic', model: 'claude-haiku-5-5', last4: null };

export const mockAiMiddleware: Middleware = {
  onRequest({ request, schemaPath }) {
    if (!schemaPath.startsWith('/ai/')) return undefined;
    const token = request.headers.get('Authorization')?.replace('Bearer ', '');
    const me = mockUsers.find((u) => `mock-${u.id}` === token);
    switch (schemaPath) {
      case '/ai/status':
        return json({ enabled: config.provider !== null, model: config.model });
      case '/ai/config/models':
        return json({ models: ['modelo-grande', 'modelo-mini'], suggested: 'modelo-mini' });
      case '/ai/config':
        if (request.method === 'DELETE') config = { provider: null, model: null, last4: null };
        if (request.method !== 'PUT') return json(config);
        return request
          .clone()
          .json()
          .then(({ provider, model, key }: { provider: 'openai'; model: string; key?: string }) => {
            config = { provider, model, last4: key?.slice(-4) ?? config.last4 };
            return json(config);
          });
      case '/ai/blocks/{id}/suggestion':
        return json({
          client_id: 'c-bs',
          client_name: 'BS Ecológico',
          process_id: 'p-nominas',
          process_name: 'NOMINA',
          confidence: 'alta',
          reason:
            'El título "Prenomina_BS.xlsx" y Aspel NOI con la Empresa 04 son de BS Ecológico.',
        });
      case '/ai/blocks/{id}/description':
        return json({
          description: 'Revisión de la prenómina en Excel y cálculo de la nómina en Aspel NOI.',
        });
      case '/ai/profitability/explanation':
        if (!canSeeProfitability(me)) return json({ message: 'Solo administración' }, 403);
        return json({
          explanation: [
            '- Planeta deja pérdida: su tarifa ($260 por hora) está por debajo del costo de los contadores ($280–$340).',
            '- La nómina de Planeta se lleva la mayoría de sus horas y tuvo reprocesos causados por el cliente.',
            '- Revisar: subir la tarifa de Planeta o cobrar aparte los reprocesos por incidencias tardías.',
          ].join('\n'),
        });
      case '/ai/ask':
        return request
          .clone()
          .json()
          .then(({ question }: { question: string }) =>
            json({
              answer: `(Simulación) Para "${question}", la IA consultaría los reportes del periodo y respondería con las cifras.`,
            }),
          );
      default:
        return undefined;
    }
  },
};
