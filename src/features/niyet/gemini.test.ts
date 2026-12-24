import { describe, expect, it, vi } from 'vitest';
import { interpretWithGemini } from './gemini';
import { countdown, note, placed } from '../../test/fixtures';

const apiKey = 'AIza-GIZLI-ANAHTAR-123';
const ctx = { now: new Date('2026-12-24T12:00'), widgets: [placed('kutu-42', countdown('Büt sınavı'))], selectedId: 'kutu-42' };
const command = { action: 'create', spec: note() };

const reply = (parts: object[], finishReason = 'STOP') =>
  new Response(JSON.stringify({ candidates: [{ content: { parts }, finishReason }] }), { status: 200 });
// Gövde bir kez okunabilir; yinelenen istek de okuyabilsin diye her çağrıda kopya döner.
const fetchReturning = (response: Response) => vi.fn<typeof fetch>(async () => response.clone());
const fetchSequence = (...responses: (() => Response)[]) => {
  let index = 0;
  return vi.fn<typeof fetch>(async () => responses[Math.min(index++, responses.length - 1)]!());
};
const answer = (value: unknown) => () => reply([{ text: JSON.stringify(value) }]);
const refusal = (status: number, reason = 'X') => () =>
  new Response(JSON.stringify({ error: { code: status, details: [{ reason }] } }), { status });
const sentBody = (fetch: ReturnType<typeof fetchSequence>, index: number) => JSON.parse(String(fetch.mock.calls[index]![1]!.body));
const hangingFetch = () =>
  vi.fn<typeof fetch>((_url, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init!.signal!;
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
const call = (fetch: typeof globalThis.fetch, extra: { signal?: AbortSignal; timeoutMs?: number } = {}) =>
  interpretWithGemini('bir not ekle', ctx, { apiKey, fetch, ...extra });
const failure = (fetch: typeof globalThis.fetch) =>
  call(fetch).then(() => { throw new Error('hata bekleniyordu'); }, (error: Error) => error);

async function sentRequest() {
  const fetch = fetchReturning(reply([{ text: JSON.stringify(command) }]));
  await call(fetch);
  const [url, init] = fetch.mock.calls[0]!;
  return { url: String(url), init: init!, body: JSON.parse(String(init!.body)) };
}

function allKeys(value: unknown): string[] {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...allKeys(child)]);
}

describe('interpretWithGemini: istek', () => {
  it('anahtarı URL yerine x-goog-api-key başlığında POST eder', async () => {
    const { url, init } = await sentRequest();

    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe(apiKey);
    expect(String(init.body)).not.toContain(apiKey);
  });

  it('deterministik üretim ayarlarını gönderir', async () => {
    const { body } = await sentRequest();

    expect(body.generationConfig).toMatchObject({
      temperature: 0,
      seed: 7,
      maxOutputTokens: 2048,
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
      responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: expect.any(Object) } },
    });
  });

  it('yanıt şemasında const, allOf ve oneOf kullanmaz', async () => {
    const { body } = await sentRequest();

    const keys = allKeys(body.generationConfig.responseFormat.text.schema);
    expect(keys).toContain('enum');
    expect(keys.filter((key) => ['const', 'allOf', 'oneOf'].includes(key))).toEqual([]);
  });

  // Gerçek API bu sınırlarla "too many states" deyip 400 döndü; sınırları validateCommand denetler.
  it('yanıt şemasına sınır değerleri koymaz', async () => {
    const { body } = await sentRequest();

    const limits = ['minimum', 'maximum', 'minItems', 'maxItems', 'additionalProperties'];
    expect(allKeys(body.generationConfig.responseFormat.text.schema).filter((key) => limits.includes(key))).toEqual([]);
  });

  it('cümleyi, tarihi ve mevcut kutuları içerikte gönderir', async () => {
    const { body } = await sentRequest();

    const contents = JSON.stringify(body.contents);
    for (const part of ['bir not ekle', '2026-12-24', '12:00', 'kutu-42', 'Büt sınavı']) expect(contents).toContain(part);
    expect(JSON.stringify(body.systemInstruction)).not.toContain('Büt sınavı');
  });
});

describe('interpretWithGemini: yanıt', () => {
  it('thought parçalarını atlayıp metin parçalarını birleştirir', async () => {
    const json = JSON.stringify(command);
    const fetch = fetchReturning(reply([{ text: 'düşünüyorum', thought: true }, { text: json.slice(0, 10) }, { text: json.slice(10) }]));

    await expect(call(fetch)).resolves.toEqual([command]);
  });

  it.each([
    ['aday yok', () => new Response('{}', { status: 200 })],
    ['boş metin', () => reply([{ text: '' }])],
    ['bozuk JSON', () => reply([{ text: 'merhaba' }])],
    ['kesik çıktı', () => reply([{ text: '{"action":"create","spec":{' }], 'MAX_TOKENS')],
    ['JSON olmayan gövde', () => new Response('<html>', { status: 200 })],
    ['olmayan kutu', () => reply([{ text: '{"action":"delete","targetId":"yok"}' }])],
  ])('invalid-output: %s', async (_name, response) => {
    await expect(call(fetchReturning(response()))).rejects.toMatchObject({ code: 'invalid-output' });
  });
});

describe('interpretWithGemini: hatalar', () => {
  const errorResponse = (status: number, reason = 'X') =>
    new Response(JSON.stringify({ error: { code: status, message: `hata ${apiKey}`, details: [{ reason }] } }), { status });

  it.each([
    [400, 'API_KEY_INVALID', 'auth'],
    [400, 'X', 'rejected'],
    [404, 'X', 'rejected'],
    [401, 'X', 'auth'],
    [403, 'X', 'auth'],
    [429, 'X', 'quota'],
    [500, 'X', 'server'],
    [503, 'X', 'server'],
  ])('HTTP %i (%s) -> %s, anahtarı sızdırmadan', async (status, reason, code) => {
    const error = await failure(fetchReturning(errorResponse(status, reason)));

    expect(error).toMatchObject({ name: expect.any(String), code, message: expect.stringMatching(/\S/) });
    expect(`${error.message} ${error.stack} ${String(error.cause)}`).not.toContain(apiKey);
  });

  it('fetch reddini anahtarı sızdırmadan network hatasına çevirir', async () => {
    const error = await failure(vi.fn<typeof fetch>(async () => { throw new TypeError(`Failed to fetch ${apiKey}`); }));

    expect(error).toMatchObject({ code: 'network' });
    expect(`${error.message} ${error.stack} ${String(error.cause)}`).not.toContain(apiKey);
  });

  it('süre dolunca timeout hatası verir', async () => {
    await expect(call(hangingFetch(), { timeoutMs: 20 })).rejects.toMatchObject({ code: 'timeout' });
  });

  it('kullanıcı iptalini AbortError olarak geçirir', async () => {
    const controller = new AbortController();
    const pending = call(hangingFetch(), { signal: controller.signal });

    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('interpretWithGemini: birden çok komut', () => {
  const second = { action: 'create', spec: countdown('Yılbaşı', '2027-01-01T00:00') };

  it('yanıt şeması commands dizisi ister', async () => {
    const { body } = await sentRequest();

    expect(body.generationConfig.responseFormat.text.schema).toMatchObject({
      type: 'object',
      properties: { commands: { type: 'array' } },
      required: ['commands'],
    });
  });

  it.each([
    ['iki komut', [command, second]],
    ['sekiz komut', Array.from({ length: 8 }, () => command)],
  ])('commands dizisindeki komutları sırasıyla döndürür: %s', async (_name, commands) => {
    await expect(call(fetchSequence(answer({ commands })))).resolves.toEqual(commands);
  });

  it.each([
    ['biri bozuk', [command, { action: 'create', spec: { type: 'note' } }]],
    ['biri olmayan kutuyu hedefliyor', [command, { action: 'delete', targetId: 'yok' }]],
    ['boş dizi', []],
    ['sekizden fazla', Array.from({ length: 9 }, () => command)],
  ])('invalid-output: %s', async (_name, commands) => {
    await expect(call(fetchSequence(answer({ commands })))).rejects.toMatchObject({ code: 'invalid-output' });
  });
});

describe('interpretWithGemini: şema reddi', () => {
  it('400 sonrası isteği şemasız yineler ve sonucu döndürür', async () => {
    const fetch = fetchSequence(refusal(400), answer({ commands: [command] }));

    await expect(call(fetch)).resolves.toEqual([command]);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sentBody(fetch, 0).generationConfig.responseFormat.text).toHaveProperty('schema');
    expect(sentBody(fetch, 1).generationConfig.responseFormat.text).toEqual({ mimeType: 'APPLICATION_JSON' });
    expect(sentBody(fetch, 1).contents).toEqual(sentBody(fetch, 0).contents);
  });

  it('şemasız yanıtı da doğrular', async () => {
    const fetch = fetchSequence(refusal(400), answer({ commands: [{ action: 'create', spec: { type: 'note' } }] }));

    await expect(call(fetch)).rejects.toMatchObject({ code: 'invalid-output' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('iki 400 sonrası rejected verir ve üçüncü istek atmaz', async () => {
    const fetch = fetchSequence(refusal(400), refusal(400), answer({ commands: [command] }));

    await expect(call(fetch)).rejects.toMatchObject({ code: 'rejected' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('API_KEY_INVALID yanıtında yinelemez', async () => {
    const fetch = fetchSequence(refusal(400, 'API_KEY_INVALID'), answer({ commands: [command] }));

    await expect(call(fetch)).rejects.toMatchObject({ code: 'auth' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  const refusedThenHanging = () => {
    const hanging = hangingFetch();
    let calls = 0;
    return vi.fn<typeof fetch>(async (url, init) => (++calls === 1 ? refusal(400)() : hanging(url, init)));
  };

  it('yinelenen istek aynı zaman aşımına tabidir', async () => {
    const fetch = refusedThenHanging();

    await expect(call(fetch, { timeoutMs: 20 })).rejects.toMatchObject({ code: 'timeout' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('yinelenen istek de iptal edilebilir', async () => {
    const controller = new AbortController();
    const fetch = refusedThenHanging();
    const pending = call(fetch, { signal: controller.signal });
    pending.catch(() => {}); // Beklenti aşağıda; erken ret sahipsiz kalmasın.
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
