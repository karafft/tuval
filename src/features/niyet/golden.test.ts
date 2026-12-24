import { describe, expect, it } from 'vitest';
import golden from './golden.json';
import { interpretWithRules } from './rules';
import { widgetSpecSchema } from '../kutular/schema';

const run = (intent: string) => interpretWithRules(intent, { now: new Date(golden.now), widgets: [], selectedId: null });

describe('altın niyet kümesi (yerel kurallar)', () => {
  it.each(golden.cases)('$intent', ({ intent, expected }) => {
    const command = run(intent);

    if (command.action !== 'create') throw new Error(`create bekleniyordu, gelen: ${command.action}`);
    expect(widgetSpecSchema.safeParse(command.spec).success).toBe(true);
    expect(command.spec).toMatchObject(expected);
  });

  it.each(golden.cases)('aynı niyet aynı sonucu verir: $intent', ({ intent }) => {
    expect(run(intent)).toEqual(run(intent));
  });
});
