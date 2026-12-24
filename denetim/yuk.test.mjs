// Derlenmiş siteyi yerel sunucudan eşzamanlı ister; durum kodu ve içerik birlikte doğruysa istek başarılı sayılır.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { build, preview } from 'vite';

const profile = { min_requests: 300, min_concurrency: 10, p95_ms: 200, min_duration_ms: 100, max_error_rate: 0 };
Object.assign(profile, JSON.parse(process.env.KATI_LOAD_PROFILE ?? 'null') ?? {});

test('derlenmiş site eşzamanlı isteklere doğru içerikle yanıt verir', async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), 'tuval-yuk-'));
  let server;
  try {
    await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
    const assets = (await readdir(path.join(outDir, 'assets'))).map((name) => `assets/${name}`);
    const files = await Promise.all(
      ['index.html', ...assets].map(async (name) => ({ name, body: await readFile(path.join(outDir, name)) })),
    );
    server = await preview({ logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1' } });
    const { port } = server.httpServer.address();

    const samples = [];
    const started = performance.now();
    let next = 0;
    async function worker() {
      while (next < profile.min_requests || performance.now() - started < profile.min_duration_ms) {
        const file = files[next++ % files.length];
        const begin = performance.now();
        let ok = false;
        try {
          const response = await fetch(`http://127.0.0.1:${port}/${file.name}`);
          ok = response.status === 200 && file.body.equals(Buffer.from(await response.arrayBuffer()));
        } catch {
          ok = false;
        }
        samples.push([begin, performance.now(), ok]);
      }
    }
    await Promise.all(Array.from({ length: profile.min_concurrency }, worker));

    if (process.env.KATI_EVIDENCE) {
      await writeFile(process.env.KATI_EVIDENCE, JSON.stringify({ run_id: process.env.KATI_RUN_ID, samples }));
    }
    const times = samples.map(([begin, end]) => end - begin).sort((a, b) => a - b);
    const p95 = times[Math.ceil(times.length * 0.95) - 1];
    const errors = samples.filter(([, , ok]) => !ok).length;
    console.log(`${samples.length} istek, ${profile.min_concurrency} eşzamanlı, p95 ${p95.toFixed(1)} ms, ${errors} hata`);
    assert.ok(errors / samples.length <= profile.max_error_rate, `${errors} hatalı yanıt`);
    assert.ok(p95 <= profile.p95_ms, `p95 ${p95} ms`);
  } finally {
    server?.httpServer.closeAllConnections();
    await server?.close();
    await rm(outDir, { recursive: true, force: true });
  }
});
