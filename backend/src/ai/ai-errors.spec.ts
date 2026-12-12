import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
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

describe.each([
  ['Claude', Anthropic],
  ['compatible con OpenAI', OpenAI],
])('errores de la API: %s', (_, sdk) => {
  const fail = (status: number, message = 'x') =>
    describeFailure(sdk.APIError.generate(status, { message }, message, new Headers()));

  it.each([
    [401, 'invalid key', 503, 'llave'],
    [400, 'API key not valid. Please pass a valid API key.', 503, 'llave'],
    [402, 'pay', 503, 'crédito'],
    [429, 'insufficient_quota', 503, 'crédito'],
    [400, 'Your credit balance is too low', 503, 'crédito'],
    [429, 'slow down', 503, 'ocupada'],
    [404, 'no such model', 502, 'modelo'],
    [500, 'boom', 502, '500'],
  ])('%s "%s" es %s y habla de %s', (status, message, expected, word) => {
    expect(fail(status, message)).toMatchObject({
      status: expected,
      message: expect.stringContaining(word),
    });
  });

  it('sin conexión es 503', () => {
    expect(describeFailure(new sdk.APIConnectionError({ message: 'sin red' }))?.status).toBe(503);
  });
});

it('lo que no es de la API no se traduce', () => {
  expect(describeFailure(new Error('otro'))).toBeNull();
});
