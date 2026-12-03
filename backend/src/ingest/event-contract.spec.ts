// Los ejemplos de shared/fixtures/events/ deben cumplir shared/events.schema.json.
// El agente (Rust) prueba que serializa exactamente esos mismos archivos.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';

const shared = join(__dirname, '../../../shared');
const fixturesDir = join(shared, 'fixtures/events');
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(readJson(join(shared, 'events.schema.json')) as object);

const fixtures = readdirSync(fixturesDir).filter((file) => file.endsWith('.json'));

describe('contrato del evento', () => {
  it('hay ejemplos', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  it.each(fixtures)('%s cumple el esquema', (file) => {
    validate(readJson(join(fixturesDir, file)));
    expect(validate.errors ?? []).toEqual([]);
  });

  it('rechaza un evento manual con note: null', () => {
    const event = readJson(join(fixturesDir, 'manual-sin-nota.json')) as Record<string, unknown>;
    expect(validate({ ...event, note: null })).toBe(false);
  });

  it('rechaza un evento inactivo sin idle_resolution', () => {
    const { idle_resolution: _, ...event } = readJson(join(fixturesDir, 'idle.json')) as Record<
      string,
      unknown
    >;
    expect(validate(event)).toBe(false);
  });

  it('rechaza reasignar el tiempo inactivo sin cliente', () => {
    const { client_id: _, ...event } = readJson(
      join(fixturesDir, 'idle-reasignado.json'),
    ) as Record<string, unknown>;
    expect(validate(event)).toBe(false);
  });

  it('rechaza un evento de ventana sin datos de la ventana', () => {
    const { window: _, ...event } = readJson(join(fixturesDir, 'window.json')) as Record<
      string,
      unknown
    >;
    expect(validate(event)).toBe(false);
  });
});
