import { describe, expect, it } from 'vitest';
import { interpretAllWithRules, interpretWithRules } from './rules';
import type { PlacedWidget } from '../kutular/schema';
import { countdown, note, placed, todo } from '../../test/fixtures';

const now = new Date('2026-12-24T12:00');
const run = (text: string, widgets: PlacedWidget[] = [], selectedId: string | null = null) =>
  interpretWithRules(text, { now, widgets, selectedId });

const chart = placed('g', { type: 'chart', title: 'Çalışma', kind: 'bar', points: [{ label: 'Pzt', value: 3 }], unit: '' });
const counter = placed('s', { type: 'counter', title: 'Su', count: 2, goal: 8, unit: 'bardak' });
const weather = placed('h', { type: 'weather', title: 'Hava', city: 'İzmir' });

describe('interpretWithRules: oluşturma', () => {
  it.each([
    ['15 Ocak için geri sayım', '2027-01-15'],
    ['30 Aralık için geri sayım', '2026-12-30'],
    ['15.01.2027 için geri sayım', '2027-01-15'],
    ['yarın için geri sayım', '2026-12-25'],
    ['3 gün sonra için geri sayım', '2026-12-27'],
  ])('tarih ifadesini çözer: %s', (text, date) => {
    expect(run(text)).toMatchObject({
      action: 'create',
      spec: { type: 'countdown', target: expect.stringMatching(new RegExp(`^${date}T\\d\\d:\\d\\d$`)) },
    });
  });

  it('"Bugünkü yapılacaklarım" boş yapılacaklar kutusu açar', () => {
    expect(run('Bugünkü yapılacaklarım')).toMatchObject({ action: 'create', spec: { type: 'todo', items: [] } });
  });

  it('"liste:" sonrasını maddelere böler', () => {
    expect(run('liste: süt, yumurta')).toMatchObject({
      spec: { type: 'todo', items: [{ text: 'süt', done: false }, { text: 'yumurta', done: false }] },
    });
  });

  it.each([
    ["Ankara'da hava", 'Ankara'],
    ['İzmir’de hava nasıl', 'İzmir'],
  ])('hava isteğinde şehri ekinden ayırır: %s', (text, city) => {
    expect(run(text)).toMatchObject({ action: 'create', spec: { type: 'weather', title: city, city } });
  });

  it.each([
    ["Tokyo'da saat kaç", 'Asia/Tokyo'],
    ['saat ekle', 'Europe/Istanbul'],
  ])('saat isteğinde saat dilimini seçer: %s', (text, timeZone) => {
    expect(run(text)).toMatchObject({ action: 'create', spec: { type: 'clock', timeZone } });
  });

  it.each(['asdfgh qwerty', 'bana bir pizza sipariş et'])('anlaşılmayan cümleyi nota çevirmez: %s', (text) => {
    expect(run(text)).toEqual({ action: 'unsupported', message: expect.stringMatching(/\S/) });
  });
});

describe('interpretWithRules: var olan kutu', () => {
  it('geri sayıma ilerleme çubuğu ekler', () => {
    expect(run('geri sayıma ilerleme çubuğu ekle', [placed('c', countdown())])).toEqual({
      action: 'update', targetId: 'c', spec: { ...countdown(), showProgress: true },
    });
  });

  it('listeye madde ekler, eskileri korur', () => {
    expect(run('listeye süt ekle', [placed('t', todo())])).toMatchObject({
      action: 'update',
      targetId: 't',
      spec: { items: [{ text: 'ekmek al', done: true }, { text: 'süt', done: false }] },
    });
  });

  it.each([
    ['grafiği çizgi yap', chart, { kind: 'line' }],
    ['hedefi 10 yap', counter, { goal: 10, count: 2 }],
    ['şehri Ankara yap', weather, { city: 'Ankara' }],
    ['başlığını Tatil yap', placed('n', note()), { title: 'Tatil', text: 'merhaba' }],
    ['tarihi 20 Ocak yap', placed('c', countdown()), { target: expect.stringMatching(/^2027-01-20T/) }],
  ] as const)('alanı günceller: %s', (text, widget, expected) => {
    expect(run(text, [widget])).toMatchObject({ action: 'update', targetId: widget.id, spec: expected });
  });

  it.each([
    ['geri sayımı sil', { action: 'delete' }],
    ['GERİ SAYIMI SİL', { action: 'delete' }],
    ['geri sayımı büyüt', { action: 'resize', direction: 'bigger' }],
    ['geri sayımı küçült', { action: 'resize', direction: 'smaller' }],
    ['geri sayımı sağa taşı', { action: 'move', direction: 'right' }],
  ])('tür sözcüğüyle hedefi bulur: %s', (text, expected) => {
    expect(run(text, [placed('n', note()), placed('c', countdown())])).toEqual({ ...expected, targetId: 'c' });
  });

  it('başlık eşleşmesiyle hedefi bulur', () => {
    const widgets = [placed('a', countdown('Final')), placed('b', countdown('Tatil'))];

    expect(run('Tatil kutusunu sil', widgets)).toEqual({ action: 'delete', targetId: 'b' });
  });

  it('seçili kutuyu tür sözcüğüne tercih eder', () => {
    const widgets = [placed('a', countdown('Final')), placed('b', countdown('Tatil'))];

    expect(run('geri sayımı sil', widgets, 'b')).toEqual({ action: 'delete', targetId: 'b' });
  });

  it('tek kutu varsa hedef adı olmadan onu kullanır', () => {
    expect(run('büyüt', [placed('n', note())])).toEqual({ action: 'resize', targetId: 'n', direction: 'bigger' });
  });

  it('birden çok aday varsa ambiguous hatası atar', () => {
    const widgets = [placed('a', countdown('Final')), placed('b', countdown('Tatil'))];

    expect(() => run('geri sayımı sil', widgets)).toThrow(expect.objectContaining({ code: 'ambiguous' }));
  });
});

describe('interpretAllWithRules', () => {
  const ctx = { now, widgets: [], selectedId: null };

  it.each([
    ['İstanbul hava durumu ve yılbaşına geri sayım', ['weather', 'countdown']],
    ["Ankara'da hava, Tokyo'da saat kaç", ['weather', 'clock']],
    ["Ankara'da hava; liste: süt", ['weather', 'todo']],
    ["Ankara'da hava bir de saat ekle", ['weather', 'clock']],
    ["saat ekle, Ankara'da hava ve 15 Ocak için geri sayım", ['clock', 'weather', 'countdown']],
  ])('her parça kutu veriyorsa hepsini sırasıyla oluşturur: %s', (text, types) => {
    const commands = interpretAllWithRules(text, ctx);

    expect(commands.map((entry) => (entry.action === 'create' ? entry.spec.type : entry.action))).toEqual(types);
  });

  it.each([
    'liste: süt, ekmek',
    'Pzt 3, Sal 5 grafiği',
    'Not al: a ve b',
    "Not al: şemsiye, Ankara'da hava",
    "liste: süt, Ankara'da hava",
    "Ankara'da hava ve asdfgh",
    'asdfgh, qwerty',
    "Ankara'da hava",
  ])('bölünemeyen cümleyi tek komut olarak yorumlar: %s', (text) => {
    expect(interpretAllWithRules(text, ctx)).toEqual([interpretWithRules(text, ctx)]);
  });

  it('düzenleme cümlesini bölmeden var olan kutuya uygular', () => {
    const withCountdown = { ...ctx, widgets: [placed('c', countdown())] };

    expect(interpretAllWithRules('geri sayımı sil', withCountdown)).toEqual([{ action: 'delete', targetId: 'c' }]);
  });
});
