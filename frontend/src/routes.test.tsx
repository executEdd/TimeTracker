import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { pages } from './pages';
import { routes } from './routes';

const render = (path: string) =>
  renderToString(
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />,
  );

describe('rutas', () => {
  it.each(pages)('$path muestra $label y la marca en el menú', ({ path, label }) => {
    const html = render(path);
    expect(html).toContain(`${label}</h1>`);

    const active = html.match(/<a [^>]*aria-current="page"[^>]*>/g) ?? [];
    expect(active).toHaveLength(1);
    expect(active[0]).toContain(`href="${path}"`);
  });
});
