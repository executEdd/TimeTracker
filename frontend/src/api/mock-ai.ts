// Simulación de la IA (decisión 010) para trabajar sin backend (VITE_MOCK=1): respuestas fijas
// con los clientes del seed, para ver los botones y los textos sin gastar en la API.
import type { Middleware } from 'openapi-fetch';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

export const mockAiMiddleware: Middleware = {
  onRequest({ request, schemaPath }) {
    if (!schemaPath.startsWith('/ai/')) return undefined;
    switch (schemaPath) {
      case '/ai/status':
        return json({ enabled: true, model: 'claude-haiku-5-5' });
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
