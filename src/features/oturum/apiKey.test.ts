import { beforeEach, describe, expect, it } from 'vitest';
import { clearApiKey, getApiKey, setApiKey } from './apiKey';

beforeEach(() => localStorage.clear());

describe('Gemini anahtarı deposu', () => {
  it('anahtar yoksa boş değer döner', () => {
    expect(getApiKey('u1')).toBeFalsy();
  });

  it('anahtarı yalnızca sahibi için saklar', () => {
    setApiKey('u1', 'anahtar-1');

    expect(getApiKey('u1')).toBe('anahtar-1');
    expect(getApiKey('u2')).toBeFalsy();
  });

  it('silinen anahtar localStorage içinde kalmaz', () => {
    setApiKey('u1', 'anahtar-1');

    clearApiKey('u1');

    expect(getApiKey('u1')).toBeFalsy();
    expect(Object.values({ ...localStorage })).not.toContain('anahtar-1');
  });
});
