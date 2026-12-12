import { describe, expect, it } from 'vitest';
import type { Role, SessionUser } from '../../auth/session';
import { examplesFor } from './ContiChat';

const user = (role: Role): SessionUser => ({
  id: 'u1',
  name: 'Persona',
  email: 'persona@despacho.test',
  role,
});

const money = /margen|costo|tarifa|ingreso/i;

describe('preguntas de ejemplo de Conti', () => {
  it('administración ve la del margen', () => {
    expect(examplesFor(user('ADMIN')).join(' ')).toMatch(money);
    expect(examplesFor(user('SUPERUSER')).join(' ')).toMatch(money);
  });

  it('supervisión ve preguntas del despacho, pero ninguna de dinero', () => {
    const examples = examplesFor(user('SUPERVISOR'));
    expect(examples).toContain('¿Quién trabajó más horas esta semana?');
    expect(examples.join(' ')).not.toMatch(money);
  });

  it('un contador ve preguntas de su propio trabajo', () => {
    const examples = examplesFor(user('OPERATOR'));
    expect(examples).toContain('¿Cuántas horas de nómina llevo este mes?');
    expect(examples.join(' ')).not.toMatch(money);
  });
});
