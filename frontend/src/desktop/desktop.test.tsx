// La web dentro de la ventana "Dashboard" del agente.
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemoryStorage } from '../test/memory-storage';

const agent = vi.hoisted(() => ({
  commands: {
    dashboardToken: vi.fn(),
    dashboardTokenRejected: vi.fn(),
    openPanel: vi.fn(),
  },
  events: { sessionChanged: { listen: vi.fn() }, privacyChanged: { listen: vi.fn() } },
}));
vi.mock('@agent/bindings', () => agent);

const API = 'https://api.despacho.mx';
const USER = { id: 'u1', name: 'Contador Uno', email: 'c1@despacho.mx', role: 'OPERATOR' };
const reload = vi.fn();
const request = vi.fn<(req: Request) => Promise<Response>>();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** Carga los módulos como en una página nueva, con lo que el agente deja en `window`. */
async function openWindow() {
  vi.resetModules();
  const { connectDesktop, desktopStatus } = await import('./connect');
  await connectDesktop();
  const { getSession } = await import('../auth/session');
  const { routes } = await import('../routes');
  return { desktopStatus, getSession, routes };
}

async function render(routes: Parameters<typeof createMemoryRouter>[0], path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  await vi.waitFor(() => expect(router.state.initialized).toBe(true));
  return { html: renderToString(<RouterProvider router={router} />), router };
}

beforeEach(() => {
  vi.clearAllMocks();
  useMemoryStorage();
  vi.stubGlobal('window', {
    __TIMETRACKER_DESKTOP__: { apiBaseUrl: API },
    location: { reload },
  });
  vi.stubGlobal('fetch', request);
});

describe('ventana Dashboard del agente', () => {
  it('entra con la sesión del agente, contra su servidor, sin guardar el token en disco', async () => {
    agent.commands.dashboardToken.mockResolvedValue('token-agente');
    request.mockResolvedValue(json(USER));

    const { desktopStatus, getSession } = await openWindow();

    expect(desktopStatus()).toBe('ready');
    expect(getSession()).toEqual({ token: 'token-agente', user: USER });
    expect(request.mock.calls[0]?.[0].url).toBe(`${API}/me`);
    expect(request.mock.calls[0]?.[0].headers.get('Authorization')).toBe('Bearer token-agente');
    expect(localStorage.getItem('timetracker.session')).toBeNull();
  });

  it('no muestra Salir: la sesión se cierra desde la bandeja', async () => {
    agent.commands.dashboardToken.mockResolvedValue('token-agente');
    request.mockImplementation(async () => json(USER));
    const { routes } = await openWindow();
    const { html } = await render(routes, '/revision');
    expect(html).toContain('Contador Uno');
    expect(html).not.toContain('aria-label="Salir"');
  });

  it('sin sesión manda a entrar en la bandeja, sin pedir la contraseña aquí', async () => {
    agent.commands.dashboardToken.mockResolvedValue(null);
    const { routes } = await openWindow();
    const { html, router } = await render(routes, '/revision');
    expect(router.state.location.pathname).toBe('/login');
    expect(html).toContain('Inicia sesión en TimeTracker');
    expect(html).not.toContain('type="password"');
    expect(request).not.toHaveBeenCalled();
  });

  it('sin conexión lo dice, en vez de pedir que entre', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    agent.commands.dashboardToken.mockResolvedValue('token-agente');
    request.mockRejectedValue(new TypeError('Failed to fetch'));
    const { desktopStatus, routes } = await openWindow();
    expect(desktopStatus()).toBe('offline');
    expect((await render(routes, '/login')).html).toContain('Sin conexión con el servidor');
  });

  it('con un 401 el agente cierra la sesión y la página se vuelve a cargar', async () => {
    agent.commands.dashboardToken.mockResolvedValue('token-vencido');
    request.mockResolvedValue(json({}, 401));
    const { getSession } = await openWindow();
    expect(agent.commands.dashboardTokenRejected).toHaveBeenCalledWith('token-vencido');
    expect(reload).toHaveBeenCalled();
    expect(getSession()).toBeNull();
  });
});
