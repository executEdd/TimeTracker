// Contra un servidor local que responde lo que se le pida: ninguna prueba sale a internet.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import OpenAI from 'openai';
import { z } from 'zod';
import { CompatibleProvider } from './openai-compatible';
import { MAX_TOOL_ROUNDS } from './providers';

type Body = { messages: { role: string; content: string }[] } & Record<string, unknown>;

describe('IA compatible con OpenAI', () => {
  let server: Server;
  let replies: object[];
  let requests: Body[];
  let ai: CompatibleProvider;

  beforeEach(async () => {
    replies = [];
    requests = [];
    server = createServer((req, res) => {
      let text = '';
      req.on('data', (chunk) => {
        text += chunk;
      });
      req.on('end', () => {
        requests.push(JSON.parse(text));
        const message = replies.length > 1 ? replies.shift() : replies[0];
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message }] }));
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    ai = new CompatibleProvider(new OpenAI({ apiKey: 'x', baseURL, maxRetries: 0 }), 'modelo');
  });
  afterEach(() => new Promise((done) => server.close(done)));

  const input = { system: 'S', prompt: 'P', maxTokens: 100, effort: 'low' as const };
  const schema = z.object({ nota: z.string() });
  const run = jest.fn(async ({ mes }: { mes: string }) => `12 horas en ${mes}`);
  const tools = [
    betaZodTool({
      name: 'horas',
      description: 'd',
      inputSchema: z.object({ mes: z.string() }),
      run,
    }),
  ];
  const ask = () =>
    ai.withTools({ ...input, messages: [{ role: 'user', content: '¿Horas?' }], tools });
  const call = (name: string, args: string) => ({
    role: 'assistant',
    content: null,
    tool_calls: [{ id: 't1', type: 'function', function: { name, arguments: args } }],
  });

  it('lee el JSON aunque venga envuelto, y reintenta si no cumple el esquema', async () => {
    replies = [{ content: 'No sé' }, { content: 'Claro:\n```json\n{"nota":"Nómina"}\n```' }];
    expect(await ai.json(schema, input)).toEqual({ nota: 'Nómina' });
    expect(requests).toHaveLength(2);
    expect(requests[0].messages[0].content).toContain('"nota"');
  });

  it('si insiste en un formato malo, falla en vez de inventar', async () => {
    replies = [{ content: '{"otra":1}' }];
    await expect(ai.json(schema, input)).rejects.toMatchObject({ status: 502 });
    expect(requests).toHaveLength(2);
  });

  it('usa las herramientas y responde con lo que devuelven', async () => {
    replies = [call('horas', '{"mes":"mayo"}'), { role: 'assistant', content: 'Fueron 12.' }];
    expect(await ask()).toBe('Fueron 12.');
    expect(requests[1].messages.at(-1)).toEqual({
      role: 'tool',
      tool_call_id: 't1',
      content: '12 horas en mayo',
    });
  });

  it('una llamada mal hecha vuelve a la IA como error, sin correr la herramienta', async () => {
    run.mockClear();
    for (const bad of [call('horas', '{}'), call('borrar', '{}'), call('horas', 'no es json')]) {
      requests = [];
      replies = [bad, { role: 'assistant', content: 'Listo' }];
      expect(await ask()).toBe('Listo');
      expect(requests[1].messages.at(-1)?.content).toMatch(/^Error: /);
    }
    expect(run).not.toHaveBeenCalled();
  });

  it('no da vueltas sin fin', async () => {
    replies = [call('horas', '{"mes":"mayo"}')];
    await expect(ask()).rejects.toMatchObject({ status: 502 });
    expect(requests).toHaveLength(MAX_TOOL_ROUNDS);
  });
});
