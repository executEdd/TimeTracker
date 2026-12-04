// Notas de voz → texto. Solo transcribe: el cliente, el proceso y las horas siguen saliendo de las
// reglas. Gemini es para pruebas (en el plan gratuito Google puede usar el audio); para producción
// se cambia por otra implementación sin tocar el bot. El audio no se guarda.

export interface Transcriber {
  transcribe(audio: Buffer, mimeType: string): Promise<string>;
}

/** Tope de espera de Gemini: sin él, un modelo saturado deja al bot sin responder. */
const TIMEOUT_MS = 30_000;

const PROMPT =
  'Transcribe literalmente este audio en español. Responde solo con el texto, sin comentarios.';

export class GeminiTranscriber implements Transcriber {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async transcribe(audio: Buffer, mimeType: string): Promise<string> {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: mimeType, data: audio.toString('base64') } },
              ],
            },
          ],
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini respondió ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    return (body.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();
  }
}
