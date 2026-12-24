import type { Page, Route } from '@playwright/test';
import { accept, articles, button, composer, currentUserId, expect, register, say, test } from './helpers';

const API = 'https://generativelanguage.googleapis.com/**';
const KEY = 'test-anahtari-123';
const SENTENCE = 'hocaya yazmayı bana hatırlat';

const note = (title: string, text: string) => ({ action: 'create', spec: { type: 'note', title, text } });

function reply(route: Route, command: unknown = note('Hoca', 'Hocaya yaz')) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(command) }] }, finishReason: 'STOP' }] }),
  });
}

const fail = (route: Route, status: number) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":{}}' });

async function setup(page: Page, handler: (route: Route) => unknown) {
  await page.route(API, async (route) => {
    await handler(route);
  });
  await register(page);
  const userId = await currentUserId(page);
  await page.evaluate(([id, key]) => localStorage.setItem(`tuval:anahtar:${id}`, key!), [userId, KEY]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Yapay zekâ açık', exact: true })).toBeVisible();
}

test('arayüzden kaydedilen anahtar başlıkta gider, URL içinde geçmez ve yanıt önizleme olur', async ({ page }) => {
  const requests: { url: string; key: string | undefined }[] = [];
  await page.route(API, (route) => {
    requests.push({ url: route.request().url(), key: route.request().headers()['x-goog-api-key'] });
    return reply(route);
  });
  await register(page);
  await page.getByRole('button', { name: 'Yapay zekâ kapalı', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Yapay zekâ', exact: true });
  await dialog.getByLabel('Gemini API anahtarı').fill(KEY);
  await button(dialog, 'Anahtarı kaydet').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Yapay zekâ açık', exact: true })).toBeVisible();

  await say(page, SENTENCE);

  await expect(page.getByRole('article', { name: 'Hoca' })).toHaveAttribute('data-preview', 'true');
  expect(requests).toHaveLength(1);
  expect(requests[0]!.key).toBe(KEY);
  expect(requests[0]!.url).not.toContain(KEY);
});

const FAILURES: [string, (route: Route) => Promise<void>][] = [
  ['429 kota', (route) => fail(route, 429)],
  ['500 sunucu', (route) => fail(route, 500)],
  ['ağ kesintisi', (route) => route.abort('internetdisconnected')],
  ['bozuk JSON', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{bozuk' })],
];

for (const [name, handler] of FAILURES) {
  test(`${name} hatasında uyarı çıkar, cümle korunur ve sayfa çalışmaya devam eder`, async ({ page }) => {
    await setup(page, handler);

    await say(page, SENTENCE);

    await expect(page.getByRole('alert')).toContainText(/\p{L}{3}/u);
    await expect(composer(page)).toHaveValue(SENTENCE);
    await expect(articles(page)).toHaveCount(0);
    await expect(button(page, 'Tekrar dene')).toBeVisible();
    await page.unroute(API);
    await page.route(API, (route) => reply(route));
    await say(page, SENTENCE);
    await expect(articles(page)).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('Tekrar dene ikinci istekte başarılı olur', async ({ page }) => {
  let calls = 0;
  await setup(page, (route) => (++calls === 1 ? fail(route, 500) : reply(route)));
  await say(page, SENTENCE);

  await button(page, 'Tekrar dene').click();

  await expect(page.getByRole('article', { name: 'Hoca' })).toHaveAttribute('data-preview', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(calls).toBe(2);
});

test('Yapay zekâ olmadan dene, Gemini çağırmadan aynı cümleden kutu kurar', async ({ page }) => {
  let calls = 0;
  await setup(page, (route) => {
    calls++;
    return fail(route, 429);
  });
  await say(page, 'liste: süt, ekmek');

  await button(page, 'Yapay zekâ olmadan dene').click();

  await expect(articles(page)).toHaveAttribute('data-widget-type', 'todo');
  await expect(articles(page)).toHaveAttribute('data-preview', 'true');
  expect(calls).toBe(1);
});

test('bekleyen istekte Vazgeç kutu eklemez ve cümleyi korur', async ({ page }) => {
  const pending: Route[] = [];
  await setup(page, (route) => void pending.push(route));
  await say(page, SENTENCE);
  await expect.poll(() => pending.length).toBe(1);

  await button(page, 'Vazgeç').click();
  await reply(pending[0]!).catch(() => {}); // İstek iptal edildiyse yanıtlanamaz.

  await expect(button(page, 'Vazgeç')).toHaveCount(0);
  await expect(composer(page)).toHaveValue(SENTENCE);
  await expect(articles(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('istek sürerken ikinci Enter yeni istek atmaz', async ({ page }) => {
  const pending: Route[] = [];
  await setup(page, (route) => void pending.push(route));

  await say(page, SENTENCE);
  await page.keyboard.press('Enter');
  await expect(button(page, 'Vazgeç')).toBeVisible();
  await expect.poll(() => pending.length).toBe(1);
  await reply(pending[0]!);
  await expect(articles(page)).toHaveCount(1);

  expect(pending).toHaveLength(1);
});

test('modelden gelen HTML düz metin olarak görünür ve çalışmaz', async ({ page }) => {
  const title = '<img src=x onerror="window.__xss=1">';
  const text = '<script>window.__xss=1</script>';
  await setup(page, (route) => reply(route, note(title, text)));

  await say(page, SENTENCE);
  await accept(page);

  const article = page.getByRole('article', { name: title, exact: true });
  await expect(article.getByText(title, { exact: true })).toBeVisible();
  await expect(article.getByRole('textbox', { name: 'Not metni' })).toHaveValue(text);
  await expect(article.locator('img, script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
});
