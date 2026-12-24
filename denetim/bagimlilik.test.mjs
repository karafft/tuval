import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const json = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'));

test('kilit dosyası package.json ile aynı sürüm aralıklarını taşır', async () => {
  const [manifest, lock] = await Promise.all([json('package.json'), json('package-lock.json')]);
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  assert.deepEqual(lock.packages[''].devDependencies, manifest.devDependencies);
});

test('kilitlenen her paket npm kaynağından gelir ve özet değeri taşır', async () => {
  const lock = await json('package-lock.json');
  const suspicious = Object.entries(lock.packages)
    .filter(([name, entry]) => name && !entry.inBundle && !(entry.resolved?.startsWith('https://registry.npmjs.org/') && entry.integrity))
    .map(([name]) => name);
  assert.deepEqual(suspicious, []);
});

test('bilinen güvenlik açığı taşıyan paket yok', () => {
  const result = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8' });
  const { metadata, error } = JSON.parse(result.stdout);
  assert.equal(error, undefined, 'npm audit çalışamadı');
  assert.equal(metadata.vulnerabilities.total, 0, JSON.stringify(metadata.vulnerabilities));
});
