import { leaseDecision } from './agent-session';

describe('una cuenta, un agente', () => {
  it('una cuenta sin agente abierto se aparta', () => {
    expect(leaseDecision(null, 'a1')).toBe('create');
  });

  it('la misma instalación vuelve a entrar (token vencido, reinicio del agente)', () => {
    expect(leaseDecision({ agentId: 'a1' }, 'a1')).toBe('renew');
  });

  it('otra instalación (otra sesión de Windows) no puede entrar', () => {
    expect(leaseDecision({ agentId: 'a1' }, 'a2')).toBe('conflict');
  });
});
