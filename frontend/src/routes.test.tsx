import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockLogin } from './api/mock';
import { type Session, setSession } from './auth/session';
import { markWelcomeSeen } from './lib/welcome';
import { pages } from './pages';
import { routes } from './routes';
import { useMemoryStorage } from './test/memory-storage';

// Las rutas tienen loaders: se espera a que el router termine de cargar antes de renderizar.
async function load(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  if (!router.state.initialized) {
    await new Promise<void>((resolve) => {
      const unsubscribe = router.subscribe((state) => {
        if (state.initialized) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
  return router;
}

const render = async (path: string) => renderToString(<RouterProvider router={await load(path)} />);

const loginAs = (user: string) => setSession(mockLogin(user) as Session);

beforeEach(() => {
  useMemoryStorage();
});

describe('rutas', () => {
  it.each(pages)('$path muestra $label y la marca en el menú', async ({ path, label }) => {
    loginAs('admin');
    const html = await render(path);
    expect(html).toContain(`${label}</h1>`);

    const active = html.match(/<a [^>]*aria-current="page"[^>]*>/g) ?? [];
    expect(active).toHaveLength(1);
    expect(active[0]).toContain(`href="${path}"`);
  });

  it('/perfil no está en el menú, pero cualquiera llega desde su nombre', async () => {
    loginAs('contador1');
    const html = await render('/perfil');
    expect(html).toContain('Mi perfil</h1>');
    expect(html).toContain('href="/perfil"');
  });

  it('ya no existe la sección de reglas aprendidas', () => {
    expect(pages.map(({ path }) => path)).not.toContain('/reglas');
  });
});

describe('menú según el rol', () => {
  it('un contador no ve "Usuarios y tarifas"', async () => {
    loginAs('contador1');
    const html = await render('/revision');
    expect(html).not.toContain('href="/usuarios"');
    expect(html).toContain('href="/reportes"');
  });

  it('un contador que entra directo a /usuarios vuelve al inicio', async () => {
    loginAs('contador1');
    const router = await load('/usuarios');
    expect(router.state.location.pathname).toBe('/');
  });

  it('el administrador sí ve "Usuarios y tarifas"', async () => {
    loginAs('admin');
    expect(await render('/revision')).toContain('href="/usuarios"');
  });
});

// Las etiquetas de las pestañas, en orden.
const tabsOf = (html: string) => [...html.matchAll(/role="tab"[^>]*>([^<]+)/g)].map((m) => m[1]);

describe('reportes según el rol', () => {
  it('el administrador ve la pestaña Rentabilidad', async () => {
    loginAs('admin');
    expect(tabsOf(await render('/reportes'))).toContain('Rentabilidad');
  });

  it('supervisión no ve la pestaña Rentabilidad, pero sí las demás', async () => {
    // La simulación no tiene supervisor (el seed tampoco): la sesión se arma aquí.
    setSession({
      token: 'mock-u-supervisora',
      user: {
        id: 'u-supervisora',
        name: 'Supervisora',
        email: 'supervisora@despacho.test',
        role: 'SUPERVISOR',
      },
    });
    expect(tabsOf(await render('/reportes'))).toEqual([
      'Actividad top',
      'Horas',
      'Tiempo no registrado',
      'Reprocesos',
    ]);
  });

  it('un contador tampoco la ve', async () => {
    loginAs('contador1');
    expect(tabsOf(await render('/reportes'))).not.toContain('Rentabilidad');
  });
});

describe('login', () => {
  it('la primera vez, sin sesión, se muestran los primeros pasos', async () => {
    const router = await load('/reportes');
    expect(router.state.location.pathname).toBe('/bienvenida');
    expect(await render('/bienvenida')).toContain('Tu tiempo se registra solo');
  });

  it('después, sin sesión, cualquier sección redirige a /login', async () => {
    markWelcomeSeen();
    const router = await load('/reportes');
    expect(router.state.location.pathname).toBe('/login');
  });

  it('/login muestra el formulario y no el menú', async () => {
    const html = await render('/login');
    expect(html).toContain('Iniciar sesión</h1>');
    expect(html).toContain('type="password"');
    expect(html).not.toContain('href="/revision"');
  });

  it('con sesión, /login lleva al inicio', async () => {
    loginAs('contador1');
    const router = await load('/login');
    expect(router.state.location.pathname).toBe('/');
  });

  it('/acceso (Ver mi día desde la bandeja) no pide login aunque no haya sesión', async () => {
    const router = await load('/acceso');
    expect(router.state.location.pathname).toBe('/acceso');
  });

  it('/acceso tampoco lleva al inicio si ya hay otra sesión: la reemplaza', async () => {
    loginAs('admin');
    const router = await load('/acceso');
    expect(router.state.location.pathname).toBe('/acceso');
  });
});
