import type { Locator, Page } from '@playwright/test';
import { articles, button, composer, create, currentUserId, expect, register, say, test } from './helpers';

const CREATED = '2026-12-01T09:00:00.000Z';
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

const box = (spec: { type: string; title: string; [key: string]: unknown }, w = 3, h = 3, x = 0) => ({
  id: `kutu-${spec.title}`, spec, x, y: 0, w, h, createdAt: CREATED, history: [],
});

const todo = (title: string, count: number, done = false) => ({
  type: 'todo', title, items: Array.from({ length: count }, (_, i) => ({ text: `madde ${i + 1}`, done })),
});

const lineChart = (title: string, values: number[]) => ({
  type: 'chart', title, kind: 'line', unit: '', points: values.map((value, i) => ({ label: `G${i + 1}`, value })),
});

/** Kayıtlı tuvali doğrudan yazıp yükler. */
async function seed(page: Page, widgets: ReturnType<typeof box>[]) {
  await register(page);
  await page.evaluate(
    ([id, value]) => localStorage.setItem(`tuval:kutular:${id}`, value!),
    [await currentUserId(page), JSON.stringify({ v: 1, widgets })],
  );
  await page.reload();
  await expect(articles(page)).toHaveCount(widgets.length);
}

async function openSettings(page: Page, name: 'Yapay zekâ kapalı' | 'Yapay zekâ açık') {
  await button(page, name).click();
  const dialog = page.getByRole('dialog', { name: 'Yapay zekâ', exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

const background = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);

const borderWidths = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth];
  });

const occurrences = async (locator: Locator, word: string) => (await locator.innerText()).split(word).length - 1;

test('anahtar yokken ayar penceresi paragrafsızdır, silme düğmesi yerine ücretsiz anahtar bağlantısı vardır', async ({ page }) => {
  await register(page);

  const dialog = await openSettings(page, 'Yapay zekâ kapalı');

  await expect(dialog.locator('p:visible')).toHaveCount(0);
  await expect(button(dialog, 'Kaydet')).toBeVisible();
  await expect(button(dialog, 'Anahtarı sil')).toHaveCount(0);
  const link = dialog.getByRole('link', { name: 'Ücretsiz anahtar al' });
  await expect(link).toHaveAttribute('href', 'https://aistudio.google.com/apikey');
  await expect(link).toHaveAttribute('target', '_blank');
});

test('anahtar varken silme düğmesi görünür, bağlantı ve kayıtlı anahtar yer tutucusu görünmez', async ({ page }) => {
  await register(page);
  await page.evaluate(([id]) => localStorage.setItem(`tuval:anahtar:${id}`, 'test-anahtari-123'), [await currentUserId(page)]);
  await page.reload();

  const dialog = await openSettings(page, 'Yapay zekâ açık');

  await expect(button(dialog, 'Anahtarı sil')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Ücretsiz anahtar al' })).toHaveCount(0);
  await expect(dialog.getByPlaceholder('Kayıtlı anahtar var')).toHaveCount(0);
});

test('"Anahtar hakkında" ipucu odakla açılır, Escape yalnız ipucunu kapatır', async ({ page }) => {
  await register(page);
  const dialog = await openSettings(page, 'Yapay zekâ kapalı');
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toHaveCount(0);

  await button(dialog, 'Anahtar hakkında').focus();
  await expect(tooltip).toHaveText("Yalnızca bu tarayıcıda saklanır ve Google'a gönderilir.");
  await page.keyboard.press('Escape');

  await expect(tooltip).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('giriş ekranında tanıtım cümlesi yoktur', async ({ page }) => {
  await page.goto('/');

  await expect(button(page, 'Giriş yap')).toBeVisible();

  await expect(page.getByRole('main').locator('p')).toHaveCount(0);
});

test('yer tutucu boş tuvalde örnek verir, kutu gelince soruya döner ve ayrı ipucu satırı yoktur', async ({ page }) => {
  await register(page);
  await expect(composer(page)).toHaveAttribute('placeholder', "Örneğin: Ankara'da hava");
  await expect(page.getByText(/Ne görmek istediğini yaz/)).toHaveCount(0);

  await create(page, 'Not al: hocaya yaz');

  await expect(composer(page)).toHaveAttribute('placeholder', 'Ne istiyorsun?');
});

test('todo kutularında sayaç satırı yoktur', async ({ page }) => {
  await seed(page, [box(todo('Açık', 2)), box(todo('Biten', 2, true), 3, 3, 3), box(todo('Boş', 0), 3, 3, 6)]);

  await expect(page.getByRole('region', { name: 'Tuval' })).not.toContainText(/madde kaldı|Hepsi tamam|Liste boş/);
});

test('8 maddeden uzun liste "Tümünü göster" ile açılır ve işaretlenen madde kaybolmaz', async ({ page }) => {
  await seed(page, [box(todo('Kısa', 8)), box(todo('Uzun', 10), 3, 3, 3)]);
  const short = page.getByRole('article', { name: 'Kısa' });
  const long = page.getByRole('article', { name: 'Uzun' });
  await expect(short.getByRole('checkbox')).toHaveCount(8);
  await expect(button(short, 'Tümünü göster')).toHaveCount(0);
  await expect(long.getByRole('checkbox')).toHaveCount(8);

  await button(long, 'Tümünü göster').click();

  await expect(long.getByRole('checkbox')).toHaveCount(10);
  const last = long.getByRole('checkbox', { name: 'madde 10', exact: true });
  await last.check();
  await expect(last).toBeChecked();
});

test('hava kutusunda şehir bir kez görünür ve "hissedilen" yazmaz', async ({ page }) => {
  await seed(page, [
    box({ type: 'weather', title: 'Hava durumu', city: 'Ankara' }, 4, 2),
    box({ type: 'weather', title: 'Ankara', city: 'Ankara' }, 4, 2, 4),
  ]);

  for (const name of ['Hava durumu', 'Ankara']) {
    const article = page.getByRole('article', { name, exact: true });
    await expect(article).toContainText(/4\s*°/);
    await expect(article).not.toContainText('hissedilen');
    expect(await occurrences(article, 'Ankara')).toBe(1);
  }
});

test('yeni hava kutusunun başlığı şehrin adıdır', async ({ page }) => {
  await register(page);

  await create(page, "Ankara'da hava");

  await expect(page.getByRole('article', { name: 'Ankara', exact: true })).toHaveAttribute('data-widget-type', 'weather');
});

test('önizleme açıkken tek dolu birincil düğme "Evet, sakla"dır', async ({ page }) => {
  await register(page);
  const send = button(page, 'Gönder');
  expect(await background(send)).not.toBe(TRANSPARENT);

  await say(page, 'Not al: hocaya yaz');

  await expect(button(page, 'Evet, sakla')).toBeVisible();
  await expect.poll(() => background(send)).toBe(TRANSPARENT);
  expect(await background(button(page, 'Evet, sakla'))).not.toBe(TRANSPARENT);
});

test('önizlemede de kaydedilen kutuda da kenarlık yoktur', async ({ page }) => {
  await register(page);
  await say(page, 'Not al: hocaya yaz');
  const article = articles(page);
  await expect(article).toHaveAttribute('data-preview', 'true');
  expect(await borderWidths(article)).toEqual(['0px', '0px', '0px', '0px']);

  await button(page, 'Evet, sakla').click();

  await expect(article).not.toHaveAttribute('data-preview', 'true');
  expect(await borderWidths(article)).toEqual(['0px', '0px', '0px', '0px']);
});

test('bağlantı kutusunun gövdesindeki boş alana tıklamak bağlantıyı açar', async ({ page, context }) => {
  await seed(page, [box({ type: 'link', title: 'Ders sayfası', url: 'https://example.com/ders' }, 6, 3)]);
  const requested: string[] = [];
  context.on('request', (request) => requested.push(request.url()));
  const article = page.getByRole('article', { name: 'Ders sayfası' });
  const { height } = (await article.boundingBox())!;

  // Sol kenar boşluğu: yazının ve simgenin dışında, gövdenin içinde.
  await article.click({ position: { x: 4, y: height * 0.6 } });

  await expect.poll(() => requested).toContain('https://example.com/ders');
});

test('çizgi grafiğin noktaları karedir ve tek nokta da görünür', async ({ page }) => {
  await seed(page, [box(lineChart('Üç gün', [3, 5, 2]), 5, 3), box(lineChart('Tek gün', [4]), 5, 3, 5)]);

  for (const [name, count] of [['Üç gün', 3], ['Tek gün', 1]] as const) {
    const drawing = page.getByRole('article', { name }).locator('.kutu-govde svg');
    await expect(drawing.locator('rect')).toHaveCount(count);
    await expect(drawing.locator('circle')).toHaveCount(0);
    for (const point of await drawing.locator('rect').all()) {
      await expect(point).toBeVisible();
      const { width, height } = (await point.boundingBox())!;
      expect(width).toBeCloseTo(height, 1);
    }
  }
});
