import Anthropic from '@anthropic-ai/sdk';
import { describeFailure, hasCredentials } from './ai-errors';

const noProfile = 'Z:/no/existe';

describe('hasCredentials', () => {
  it('con llave, token o perfil hay IA', () => {
    expect(hasCredentials({ ANTHROPIC_API_KEY: 'sk-ant-x' }, noProfile)).toBe(true);
    expect(hasCredentials({ ANTHROPIC_AUTH_TOKEN: 't' }, noProfile)).toBe(true);
    expect(hasCredentials({ ANTHROPIC_PROFILE: 'trabajo' }, noProfile)).toBe(true);
  });

  it('sin nada, la IA queda apagada', () => {
    expect(hasCredentials({}, noProfile)).toBe(false);
  });
});

describe('describeFailure', () => {
  const headers = new Headers();

  it('una llave inválida es 503 con un mensaje que dice qué falta', () => {
    expect(
      describeFailure(new Anthropic.AuthenticationError(401, {}, 'invalid x-api-key', headers)),
    ).toEqual({ status: 503, message: expect.stringContaining('ANTHROPIC_API_KEY') });
  });

  it('sin conexión o saturada es 503', () => {
    expect(describeFailure(new Anthropic.APIConnectionError({ message: 'sin red' }))?.status).toBe(
      503,
    );
    expect(
      describeFailure(new Anthropic.RateLimitError(429, {}, 'rate limited', headers))?.status,
    ).toBe(503);
  });

  it('otro error de la API es 502 con su código', () => {
    expect(describeFailure(new Anthropic.InternalServerError(500, {}, 'boom', headers))).toEqual({
      status: 502,
      message: expect.stringContaining('500'),
    });
  });

  it('lo que no es de la API no se traduce', () => {
    expect(describeFailure(new Error('otro'))).toBeNull();
  });
});
