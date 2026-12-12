// Las rutas de los controladores de Nest deben ser las de shared/api.openapi.yaml, el contrato
// del que se generan los tipos del frontend. Solo compara método y ruta: no usa la base de datos,
// así que corre sola con `pnpm --filter backend test:e2e test/api-contract`.
import 'reflect-metadata';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** `/blocks/:id/` y `/blocks/{id}` → `/blocks/{}`: el nombre del parámetro no importa. */
const normalize = (path: string) =>
  `/${path}`
    .replace(/\/+/g, '/')
    .replace(/\/$/, '')
    .replace(/:[^/]+|\{[^}]+\}/g, '{}');

/** `GET /blocks/{}` por cada operación de `paths:` (claves a 2 espacios, métodos a 4). */
function contractRoutes(): string[] {
  const yaml = readFileSync(join(__dirname, '../../shared/api.openapi.yaml'), 'utf8');
  const routes: string[] = [];
  let inPaths = false;
  let path: string | null = null;
  for (const line of yaml.split('\n')) {
    if (/^\S/.test(line)) inPaths = line.startsWith('paths:');
    if (!inPaths) continue;
    const pathKey = /^ {2}(\/\S*):\s*$/.exec(line);
    if (pathKey) path = pathKey[1];
    const method = /^ {4}(\w+):/.exec(line);
    if (path && method && HTTP_METHODS.includes(method[1])) {
      routes.push(`${method[1].toUpperCase()} ${normalize(path)}`);
    }
  }
  return routes;
}

/** `GET /blocks/{}` por cada método con decorador HTTP de los `*.controller.ts`. */
function nestRoutes(): string[] {
  const src = join(__dirname, '../src');
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('.controller.ts'),
  );
  const routes: string[] = [];
  for (const file of files) {
    for (const exported of Object.values(require(join(src, file)))) {
      if (typeof exported !== 'function') continue;
      const base: unknown = Reflect.getMetadata(PATH_METADATA, exported);
      if (typeof base !== 'string') continue;
      const proto = exported.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = proto[name];
        if (typeof handler !== 'function') continue;
        const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
        const sub: unknown = Reflect.getMetadata(PATH_METADATA, handler);
        if (method === undefined || typeof sub !== 'string') continue;
        routes.push(`${RequestMethod[method]} ${normalize(`${base}/${sub}`)}`);
      }
    }
  }
  return routes;
}

describe('contrato de la API', () => {
  const contract = contractRoutes();
  const nest = nestRoutes();

  it('lee rutas de los dos lados', () => {
    expect(contract.length).toBeGreaterThan(30);
    expect(nest.length).toBeGreaterThan(30);
  });

  it('cada ruta de Nest está en shared/api.openapi.yaml', () => {
    expect(nest.filter((route) => !contract.includes(route)).sort()).toEqual([]);
  });

  it('cada operación de shared/api.openapi.yaml tiene su ruta en Nest', () => {
    expect(contract.filter((route) => !nest.includes(route)).sort()).toEqual([]);
  });
});
