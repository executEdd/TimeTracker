import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockLogin } from './api/mock';
import { type Session, setSession } from './auth/session';
import { pages } from './pages';
import { routes } from './routes';
import { useMemoryStorage } from './test/memory-storage';

const render = (path: string) =>
  renderToString(
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />,
  );

const loginAs = (user: string) => setSession(mockLogin(user) as Session);

beforeEach(() => {
  useMemoryStorage();
});

describe('rutas', () => {
  it.each(pages)('$path muestra $label y la marca en el menú', ({ path, label }) => {
    loginAs('admin');
    const html = render(path);
    expect(html).toContain(`${label}</h1>`);

    const active = html.match(/<a [^>]*aria-current="page"[^>]*>/g) ?? [];
    expect(active).toHaveLength(1);
    expect(active[0]).toContain(`href="${path}"`);
  });

  it('ya no existe la sección de reglas aprendidas', () => {
    expect(pages.map(({ path }) => path)).not.toContain('/reglas');
  });
});

describe('menú según el rol', () => {
  it('un contador no ve "Usuarios y tarifas"', () => {
    loginAs('contador1');
    const html = render('/revision');
    expect(html).not.toContain('href="/usuarios"');
    expect(html).toContain('href="/reportes"');
  });

  it('el administrador sí ve "Usuarios y tarifas"', () => {
    loginAs('admin');
    expect(render('/revision')).toContain('href="/usuarios"');
  });
});
