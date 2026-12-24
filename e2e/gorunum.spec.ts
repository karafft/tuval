import type { Page } from '@playwright/test';
import { articles, currentUserId, expect, register, test } from './helpers';

const NOW = '2026-12-24T12:00:00+03:00';
const CREATED = '2026-12-01T09:00:00.000Z';

const box = (id: string, x: number, y: number, w: number, h: number, spec: object) => ({
  id, spec, x, y, w, h, createdAt: CREATED, history: [],
});

const WIDGETS = [
  box('grafik', 0, 0, 5, 3, {
    type: 'chart', title: 'Çalışma saatleri', kind: 'bar', unit: 'saat',
    points: [{ label: 'Pzt', value: 3 }, { label: 'Sal', value: 5 }, { label: 'Çar', value: 2 }, { label: 'Per', value: 4 }],
  }),
  box('liste', 5, 0, 3, 3, {
    type: 'todo', title: 'Yapılacaklar',
    items: [{ text: 'Raporu gönder', done: true }, { text: 'Süt al', done: false }],
  }),
  box('sayim', 8, 0, 4, 2, { type: 'countdown', title: 'Yılbaşı', target: '2027-01-01T00:00', showProgress: true }),
  box('hava', 8, 2, 4, 2, { type: 'weather', title: 'Hava durumu', city: 'Ankara' }),
  box('saat', 0, 3, 3, 2, { type: 'clock', title: 'Londra saati', timeZone: 'Europe/London' }),
  box('sayac', 3, 3, 3, 2, { type: 'counter', title: 'Su', count: 3, goal: 8, unit: 'bardak' }),
];

async function openAtFixedTime(page: Page) {
  await page.clock.setFixedTime(new Date(NOW));
  await register(page);
}

test('boş tuval referans görüntüyle aynıdır', async ({ page }) => {
  await openAtFixedTime(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  await expect(page).toHaveScreenshot('bos-tuval.png', { fullPage: true });
});

test('altı farklı kutuyla dolu tuval referans görüntüyle aynıdır', async ({ page }) => {
  await openAtFixedTime(page);
  const userId = await currentUserId(page);
  await page.evaluate(
    ([id, value]) => localStorage.setItem(`tuval:kutular:${id}`, value!),
    [userId, JSON.stringify({ v: 1, widgets: WIDGETS })],
  );

  await page.reload();
  await expect(articles(page)).toHaveCount(6);
  await expect(page.getByRole('article', { name: 'Hava durumu' })).toContainText(/4\s*°/);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  await expect(page).toHaveScreenshot('dolu-tuval.png', { fullPage: true });
});
