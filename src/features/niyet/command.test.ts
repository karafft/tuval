import { describe, expect, it } from 'vitest';
import { IntentError, validateCommand } from './command';
import { countdown, note, placed } from '../../test/fixtures';

const widgets = [placed('k1', countdown())];
const invalidOutput = expect.objectContaining({ code: 'invalid-output' });

describe('validateCommand', () => {
  it.each([
    { action: 'create', spec: note() },
    { action: 'create', spec: note(), size: { w: 4, h: 2 } },
    { action: 'update', targetId: 'k1', spec: countdown('Büt') },
    { action: 'resize', targetId: 'k1', direction: 'bigger' },
    { action: 'move', targetId: 'k1', direction: 'left' },
    { action: 'delete', targetId: 'k1' },
    { action: 'unsupported', message: 'Bunu yapamıyorum.' },
  ])('geçerli komutu döndürür: $action', (raw) => {
    expect(validateCommand(raw, widgets)).toEqual(raw);
  });

  it.each([
    null,
    'create',
    { action: 'explode' },
    { action: 'create', spec: { type: 'link', title: 'x', url: 'javascript:alert(1)' } },
    { action: 'move', targetId: 'k1', direction: 'north' },
  ])('şemaya uymayan çıktıyı reddeder: %o', (raw) => {
    expect(() => validateCommand(raw, widgets)).toThrow(invalidOutput);
  });

  it.each([
    { action: 'delete', targetId: 'yok' },
    { action: 'resize', targetId: 'yok', direction: 'bigger' },
    { action: 'update', targetId: 'yok', spec: countdown() },
  ])('olmayan kutuya dokunan komutu reddeder: $action', (raw) => {
    expect(() => validateCommand(raw, widgets)).toThrow(invalidOutput);
  });

  it('kutunun türünü değiştiren güncellemeyi IntentError ile reddeder', () => {
    const act = () => validateCommand({ action: 'update', targetId: 'k1', spec: note() }, widgets);

    expect(act).toThrow(IntentError);
    expect(act).toThrow(invalidOutput);
  });
});
