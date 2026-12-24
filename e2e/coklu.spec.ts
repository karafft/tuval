import type { Page } from '@playwright/test';
import { articles, button, composer, currentUserId, expect, register, say, stableBox, test } from './helpers';

const COUNTDOWN = '15 Ocak için geri sayım';
const WEATHER = "Ankara'da hava";
const COUNTER = 'su sayacı';

const previews = (page: Page) => page.locator('article[data-preview="true"]');
const ofType = (page: Page, type: string) => page.locator(`article[data-widget-type="${type}"]`);

async function threePreviews(page: Page) {
  for (const [index, sentence] of [COUNTDOWN, WEATHER, COUNTER].entries()) {
    await say(page, sentence);
    await expect(previews(page)).toHaveCount(index + 1);
  }
}

const boxes = async (page: Page) =>
  Promise.all(['countdown', 'weather', 'counter'].map((type) => stableBox(ofType(page, type))));

test('art arda üç istek onaysız üç önizleme olur ve ilk satırda çakışmadan yan yana durur', async ({ page }) => {
  await register(page);

  await threePreviews(page);

  const [countdown, weather, counter] = await boxes(page);
  expect(Math.abs(weather!.y - countdown!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(counter!.y - countdown!.y)).toBeLessThanOrEqual(1);
  expect(weather!.x).toBeGreaterThanOrEqual(countdown!.x + countdown!.width);
  expect(counter!.x).toBeGreaterThanOrEqual(weather!.x + weather!.width);
  // 4, 3 ve 3 sütun: dört sütunluk kutu bir sütun ve bir boşluk kadar geniştir.
  expect(countdown!.width).toBeGreaterThan(weather!.width + 50);
  expect(Math.abs(counter!.width - weather!.width)).toBeLessThanOrEqual(1);
});

test('her önizlemenin Evet ve Hayır düğmesi yalnız kendi kutusunu etkiler', async ({ page }) => {
  await register(page);
  await threePreviews(page);

  await button(ofType(page, 'weather'), 'Hayır').click();
  await button(ofType(page, 'counter'), 'Evet, sakla').click();

  await expect(articles(page)).toHaveCount(2);
  await expect(ofType(page, 'weather')).toHaveCount(0);
  await expect(ofType(page, 'counter')).not.toHaveAttribute('data-preview', 'true');
  await expect(ofType(page, 'countdown')).toHaveAttribute('data-preview', 'true');
  await page.reload();
  await expect(articles(page)).toHaveCount(1);
  await expect(articles(page)).toHaveAttribute('data-widget-type', 'counter');
});

test('Hepsini sakla sonrası yenilemede bütün kutular durur', async ({ page }) => {
  await register(page);
  await threePreviews(page);

  await button(page, 'Hepsini sakla').click();

  await expect(previews(page)).toHaveCount(0);
  await expect(button(page, 'Hepsini sakla')).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toBeVisible();
  await expect(articles(page)).toHaveCount(3);
});

test('Hiçbirini saklama bütün önizlemeleri kaldırır', async ({ page }) => {
  await register(page);
  await threePreviews(page);

  await button(page, 'Hiçbirini saklama').click();

  await expect(articles(page)).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toBeVisible();
  await expect(articles(page)).toHaveCount(0);
});

test('toplu düğmeler tek önizlemede yoktur, ikincisinde çıkar', async ({ page }) => {
  await register(page);
  await say(page, COUNTDOWN);
  await expect(previews(page)).toHaveCount(1);
  await expect(button(page, 'Hepsini sakla')).toHaveCount(0);
  await expect(button(page, 'Hiçbirini saklama')).toHaveCount(0);

  await say(page, WEATHER);

  await expect(button(page, 'Hepsini sakla')).toBeVisible();
  await expect(button(page, 'Hiçbirini saklama')).toBeVisible();
});

test('tek cümledeki iki istek iki önizleme olur', async ({ page }) => {
  await register(page);

  await say(page, 'İstanbul hava durumu ve yılbaşına geri sayım');

  await expect(previews(page)).toHaveCount(2);
  await expect(ofType(page, 'weather')).toHaveCount(1);
  await expect(ofType(page, 'countdown')).toHaveCount(1);
});

test('Gemini iki komut dönerse iki önizleme olur', async ({ page }) => {
  const note = (title: string) => ({ action: 'create', spec: { type: 'note', title, text: title } });
  await page.route('https://generativelanguage.googleapis.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ commands: [note('Hoca'), note('Ödev')] }) }] }, finishReason: 'STOP' }],
      }),
    }),
  );
  await register(page);
  const userId = await currentUserId(page);
  await page.evaluate((id) => localStorage.setItem(`tuval:anahtar:${id}`, 'test-anahtari-123'), userId);
  await page.reload();

  await say(page, 'hocayı ve ödevi not et');

  await expect(previews(page)).toHaveCount(2);
  await expect(page.getByRole('article', { name: 'Hoca' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Ödev' })).toBeVisible();
});

test('600px genişlikte kutular iki sütuna dizilir', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await register(page);

  await threePreviews(page);

  const [first, second, third] = await boxes(page);
  expect(Math.abs(second!.y - first!.y)).toBeLessThanOrEqual(1);
  expect(second!.x).toBeGreaterThanOrEqual(first!.x + first!.width);
  expect(Math.abs(third!.x - first!.x)).toBeLessThanOrEqual(1);
  expect(third!.y).toBeGreaterThan(first!.y);
});

test('390px genişlikte kutular tek sütuna dizilir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await register(page);

  await threePreviews(page);

  const [first, second, third] = await boxes(page);
  expect(Math.abs(second!.x - first!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(third!.x - first!.x)).toBeLessThanOrEqual(1);
  expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height);
  expect(third!.y).toBeGreaterThanOrEqual(second!.y + second!.height);
});
