// Ölçüm: niyet -> kutu doğruluğu. Kural katmanı her zaman, Gemini yalnızca GEMINI_API_KEY varsa ölçülür.
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from 'vitest';
import type { Command } from './command';
import { interpretWithGemini } from './gemini';
import golden from './golden.json';
import holdout from './holdout.json';
import { interpretWithRules } from './rules';

type Case = { intent: string; expected: Record<string, unknown> };
type Interpreter = (intent: string, now: Date) => Command | Promise<Command>;

const apiKey = process.env.GEMINI_API_KEY;

async function evaluate(name: string, now: string, cases: Case[], interpret: Interpreter) {
  let typeHits = 0;
  let fullHits = 0;
  const misses: string[] = [];
  for (const { intent, expected } of cases) {
    let spec: Record<string, unknown> | null = null;
    let outcome: string;
    try {
      const command = await interpret(intent, new Date(now));
      if (command.action === 'create') spec = command.spec;
      outcome = JSON.stringify(command);
    } catch (error) {
      outcome = String(error);
    }
    if (spec?.type === expected.type) typeHits += 1;
    const full = spec !== null && Object.entries(expected).every(([key, value]) => isDeepStrictEqual(spec[key], value));
    if (full) fullHits += 1;
    else misses.push(`  - ${intent}\n    beklenen ${JSON.stringify(expected)}\n    gelen    ${outcome}`);
  }
  console.log([`${name}: tür ${typeHits}/${cases.length}, tüm alanlar ${fullHits}/${cases.length}`, ...misses].join('\n'));
  return cases.length;
}

const sets = [['golden', golden], ['holdout', holdout]] as const;

for (const [name, set] of sets) {
  test(`kurallar / ${name}`, async () => {
    const run: Interpreter = (intent, now) => interpretWithRules(intent, { now, widgets: [], selectedId: null });
    expect(await evaluate(`Yerel kurallar / ${name}`, set.now, set.cases, run)).toBe(10);
  });
  test.skipIf(!apiKey)(`gemini / ${name}`, async () => {
    const run: Interpreter = async (intent, now) =>
      (await interpretWithGemini(intent, { now, widgets: [], selectedId: null }, { apiKey: apiKey ?? '' }))[0]!;
    expect(await evaluate(`Gemini / ${name}`, set.now, set.cases, run)).toBe(10);
  });
}
