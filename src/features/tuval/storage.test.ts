import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCanvas, saveCanvas } from './storage';
import { note, placed, todo } from '../../test/fixtures';

const key = 'tuval:kutular:u1';
const widgets = [placed('a', note()), placed('b', todo(), { x: 3 })];

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('tuval deposu', () => {
  it('kayıt yoksa boş tuval döner', () => {
    expect(loadCanvas('u1')).toEqual({ widgets: [], dropped: 0 });
  });

  it('kaydedilen kutuları aynen geri yükler', () => {
    expect(saveCanvas('u1', widgets)).toBe(true);

    expect(loadCanvas('u1')).toEqual({ widgets, dropped: 0 });
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ v: 1, widgets });
  });

  it('kullanıcıların tuvallerini ayırır', () => {
    saveCanvas('u1', widgets);

    expect(loadCanvas('u2').widgets).toEqual([]);
  });

  it.each(['{bozuk', '{"v":1,"widgets":5}', 'null'])('bozuk veride çökmez ve ham veriyi yedekler: %s', (raw) => {
    localStorage.setItem(key, raw);

    expect(loadCanvas('u1').widgets).toEqual([]);
    expect(localStorage.getItem(`${key}:yedek`)).toBe(raw);
  });

  it('tek bozuk kutu ötekileri düşürmez', () => {
    const raw = JSON.stringify({ v: 1, widgets: [widgets[0], { id: 'x' }, widgets[1]] });
    localStorage.setItem(key, raw);

    expect(loadCanvas('u1')).toEqual({ widgets, dropped: 1 });
    expect(localStorage.getItem(`${key}:yedek`)).toBe(raw);
  });

  it('kota hatasında false döner', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('dolu', 'QuotaExceededError');
    });

    expect(saveCanvas('u1', widgets)).toBe(false);
  });
});
