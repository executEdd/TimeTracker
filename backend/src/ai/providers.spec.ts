import { chatModels, suggestedModel } from './providers';

describe('modelos para Conti', () => {
  it('quita los que no conversan y los que no usan herramientas, y ordena por fecha', () => {
    expect(
      chatModels([
        { id: 'gpt-x-mini', created: 1 },
        { id: 'gpt-y', created: 3 },
        { id: 'gpt-y-audio', created: 4 },
        { id: 'otro/dibuja', created: 7, architecture: { output_modalities: ['image', 'text'] } },
        { id: 'text-embedding-9', created: 5 },
        { id: 'otro/sin-herramientas', created: 6, supported_parameters: ['max_tokens'] },
        { id: 'otro/con-herramientas', created: 2, supported_parameters: ['tools'] },
      ]),
    ).toEqual(['gpt-y', 'otro/con-herramientas', 'gpt-x-mini']);
  });

  it('sin fecha ordena por versión y quita el prefijo de Gemini', () => {
    expect(
      chatModels([{ id: 'models/gemini-9.5-flash' }, { id: 'models/gemini-10-flash' }]),
    ).toEqual(['gemini-10-flash', 'gemini-9.5-flash']);
  });

  it('sugiere el económico estable más nuevo', () => {
    expect(
      suggestedModel([
        'g-10-pro',
        'g-10-flash-preview',
        'g-10-flash-lite',
        'g-9-flash',
        'g-8-flash',
      ]),
    ).toBe('g-9-flash');
    expect(suggestedModel(['gpt-9', 'gpt-9-mini-2026-10-01', 'gpt-9-mini'])).toBe('gpt-9-mini');
    expect(suggestedModel(['g/gemini-9-pro', 'g/gemini-8-flash'])).toBe('g/gemini-8-flash');
    expect(suggestedModel(['rara/x-mini', 'openai/gpt-9-mini:batch', 'openai/gpt-9-mini'])).toBe(
      'openai/gpt-9-mini',
    );
    expect(suggestedModel(['solo-este'])).toBe('solo-este');
    expect(suggestedModel([])).toBeNull();
  });
});
