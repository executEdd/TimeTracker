import { describe, expect, it } from 'vitest';
import { mockAiMiddleware } from './mock-ai';

const explain = async (token: string) =>
  (await mockAiMiddleware.onRequest?.({
    request: new Request('http://localhost/api/ai/profitability/explanation', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ from: '2026-12-01', to: '2026-12-04' }),
    }),
    schemaPath: '/ai/profitability/explanation',
    params: {},
  } as never)) as Response;

describe('IA simulada (como en el backend)', () => {
  it('la explicación de la rentabilidad es solo para ADMIN y SUPERUSER', async () => {
    expect((await explain('mock-u-admin')).status).toBe(200);
    expect((await explain('mock-u-contador1')).status).toBe(403);
  });
});
