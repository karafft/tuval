import type { Locator, Page, Route } from '@playwright/test';
import {
  articles, button, chooseFromMenu, composer, create, currentUserId, expect, register, say, stableBox, test,
} from './helpers';

const GEMINI = 'https://generativelanguage.googleapis.com/**';
const CREATED = '2026-12-01T09:00:00.000Z';
const MOVABLE = 'Not al: hocaya yaz';

const box = (spec: { type: string; title: string; [key: string]: unknown }, w = 3, h = 3) => ({
  id: `kutu-${spec.type}`, spec, x: 0, y: 0, w, h, createdAt: CREATED, history: [],
});

const todo = (...texts: string[]) => ({ type: 'todo', title: 'Yapılacaklar', items: texts.map((text) => ({ text, done: false })) });

const chart = {
  type: 'chart', title: 'Çalışma', kind: 'bar', unit: 'saat',
  points: [{ label: 'Pzt', value: 3 }, { label: 'Sal', value: 5 }],
};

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

async function saveKey(page: Page) {
  await page.evaluate(([id]) => localStorage.setItem(`tuval:anahtar:${id}`, 'test-anahtari-123'), [await currentUserId(page)]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Yapay zekâ açık', exact: true })).toBeVisible();
}

const json = (status: number, body: unknown) => ({
  status,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify(body),
});

const reply = (route: Route, command: unknown) =>
  route.fulfill(json(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(command) }] }, finishReason: 'STOP' }] }));

/** Gemini isteklerini yanıtlamadan bekletir. */
async function holdGemini(page: Page): Promise<Route[]> {
  const pending: Route[] = [];
  await page.route(GEMINI, (route) => void pending.push(route));
  return pending;
}

const undoButton = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Geri al' });

async function moveWithNotice(page: Page) {
  await page.clock.install();
  await register(page);
  await create(page, MOVABLE);
  await chooseFromMenu(page, 'Not', 'Sağa taşı');
  await expect(undoButton(page)).toBeVisible();
}

test('önizleme gelince role taşımayan polite bölge "önizlemesi hazır" duyurur', async ({ page }) => {
  await register(page);
  const live = page.locator('[aria-live="polite"]:not([role])');
  // Ekran okuyucunun duyurması için bölge metinden önce sayfada olmalı.
  await expect(live).toHaveCount(1);
  await expect(live).not.toContainText('önizlemesi hazır');

  await say(page, MOVABLE);

  await expect(live).toContainText('önizlemesi hazır');
});

test('todo maddesi silinince odak "Yeni madde" alanına gider', async ({ page }) => {
  await seed(page, [box(todo('süt', 'ekmek'))]);

  await button(page, 'süt maddesini sil').click();

  await expect(page.getByRole('checkbox', { name: 'süt' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Yeni madde' })).toBeFocused();
});

test('Gemini hatasında "Tekrar dene" sonrası odak söz satırındadır', async ({ page }) => {
  let calls = 0;
  await page.route(GEMINI, (route) =>
    ++calls === 1
      ? route.fulfill(json(500, { error: {} }))
      : reply(route, { action: 'create', spec: { type: 'note', title: 'Hoca', text: 'Hocaya yaz' } }),
  );
  await register(page);
  await saveKey(page);
  await say(page, 'hocaya yazmayı bana hatırlat');

  await button(page, 'Tekrar dene').click();

  await expect(articles(page)).toHaveAttribute('data-preview', 'true');
  await expect(composer(page)).toBeFocused();
});

test('sayaç 0 olunca Azalt düğmesi aria-disabled olur ve odağı korur', async ({ page }) => {
  await seed(page, [box({ type: 'counter', title: 'Su', count: 1, goal: null, unit: 'bardak' }, 3, 2)]);
  const decrease = button(page, 'Azalt');
  await decrease.focus();

  await decrease.press('Enter');

  await expect(decrease).toHaveAttribute('aria-disabled', 'true');
  await expect(decrease).toBeFocused();
  await decrease.press('Enter');
  await expect(page.getByRole('article', { name: 'Su' }).locator('strong')).toHaveText('0');
});

test('fare bildirimin üzerindeyken "Geri al" kalır, ayrılınca süre sonunda kaybolur', async ({ page }) => {
  await moveWithNotice(page);
  await undoButton(page).hover();

  await page.clock.runFor(15_000);
  await page.clock.runFor(100);

  await expect(undoButton(page)).toBeVisible();
  await page.mouse.move(0, 0);
  await page.clock.runFor(11_000);
  await expect(undoButton(page)).toHaveCount(0);
});

test('odak bildirimdeyken "Geri al" kalır, odak ayrılınca süre sonunda kaybolur', async ({ page }) => {
  await moveWithNotice(page);
  await page.mouse.move(0, 0);
  await undoButton(page).focus();

  await page.clock.runFor(15_000);
  await page.clock.runFor(100);

  await expect(undoButton(page)).toBeFocused();
  await composer(page).focus();
  await page.clock.runFor(11_000);
  await expect(undoButton(page)).toHaveCount(0);
});

test('boş giriş formu gönderilince odak kullanıcı adına gider', async ({ page }) => {
  await page.goto('/');

  await button(page, 'Giriş yap').click();

  await expect(page.getByRole('textbox', { name: 'Kullanıcı adı' })).toBeFocused();
});

test('yalnız parola geçersizken gönderilince odak parola alanına gider', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Hesabın yok mu? Oluştur').click();
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill('deneme');
  await page.getByLabel('Parola', { exact: true }).fill('123');

  await button(page, 'Hesap oluştur').click();

  await expect(page.getByLabel('Parola', { exact: true })).toBeFocused();
});

test('yüksekliği 1 olan todo kutusunda "Yeni madde" alanına ulaşılır ve madde eklenir', async ({ page }) => {
  await seed(page, [box(todo('süt'), 3, 1)]);
  const article = page.getByRole('article', { name: 'Yapılacaklar' });
  const field = article.getByRole('textbox', { name: 'Yeni madde' });
  await stableBox(article);
  // Tekerlek yalnızca kullanıcının da kaydırabildiği alanları kaydırır (overflow: hidden'ı değil).
  await article.hover();
  await page.mouse.wheel(0, 500);
  await expect(field).toBeInViewport({ ratio: 0.9 });

  await field.click();
  await page.keyboard.type('ekmek');
  await page.keyboard.press('Enter');

  await expect(article.getByRole('checkbox', { name: 'ekmek' })).toHaveCount(1);
});

test('yüksekliği 1 olan grafik kutusunda çizim görünür kalır', async ({ page }) => {
  await seed(page, [box(chart, 5, 1)]);

  const drawing = page.getByRole('article', { name: 'Çalışma' }).locator('svg:has(rect)');

  await expect(drawing).toBeInViewport({ ratio: 0.9 });
  await expect(drawing.locator('rect').last()).toBeVisible();
});

test('sol kenardaki kutuda "Sola taşı" daha fazla değişemeyeceğini söyler', async ({ page }) => {
  await register(page);
  await create(page, MOVABLE);
  const article = articles(page);
  const before = await stableBox(article);

  await chooseFromMenu(page, 'Not', 'Sola taşı');

  await expect(page.getByRole('status')).toContainText('Kutu bu yönde daha fazla değişemez.');
  await expect(undoButton(page)).toHaveCount(0);
  expect(await stableBox(article)).toEqual(before);
});

test('güncelleme beklerken madde işaretlenirse eski yanıt uygulanmaz', async ({ page }) => {
  const sentence = 'listeme ekmek de gelsin';
  const pending = await holdGemini(page);
  await seed(page, [box(todo('süt'))]);
  await saveKey(page);
  await say(page, sentence);
  await expect.poll(() => pending.length).toBe(1);
  const milk = page.getByRole('checkbox', { name: 'süt' });
  await milk.check();

  await reply(pending[0]!, { action: 'update', targetId: 'kutu-todo', spec: todo('süt', 'ekmek') });

  await expect(page.getByRole('alert')).toHaveText('Kutu bu arada değişti. Tekrar dener misin?');
  await expect(milk).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'ekmek' })).toHaveCount(0);
  await expect(page.locator('[data-preview="true"]')).toHaveCount(0);
  await expect(composer(page)).toHaveValue(sentence);
});

test('360px genişlikte Gemini anahtarı kayıtlıyken yatay taşma olmaz', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await register(page, 'uzunkullaniciadi');

  await saveKey(page);

  await expect(button(page, 'Çıkış')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('depolama kotası dolunca kullanıcı uyarılır ve sayfa çalışmaya devam eder', async ({ page }) => {
  await register(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('tuval:kutular:')) throw new DOMException('dolu', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });

  await create(page, MOVABLE);

  await expect(page.getByRole('alert')).toContainText('Değişiklik kaydedilemedi. Tarayıcının depolama alanı dolu ya da kapalı.');
  await create(page, 'liste: süt, ekmek');
});

test('hava isteği 500 dönerse "Tekrar dene" ile düzelir', async ({ page }) => {
  let failing = true;
  await page.route('https://api.open-meteo.com/**', (route) => (failing ? route.fulfill(json(500, {})) : route.fallback()));
  await seed(page, [box({ type: 'weather', title: 'Hava durumu', city: 'Ankara' }, 4, 2)]);
  const article = page.getByRole('article', { name: 'Hava durumu' });
  await expect(article).toContainText('Hava durumu alınamadı.');
  failing = false;

  await button(article, 'Tekrar dene').click();

  await expect(article).toContainText(/4\s*°/);
  await expect(button(article, 'Tekrar dene')).toHaveCount(0);
});

test('bulunamayan şehir anlaşılır mesajla bildirilir', async ({ page }) => {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill(json(200, {})));

  await seed(page, [box({ type: 'weather', title: 'Hava durumu', city: 'Yokşehir' }, 4, 2)]);

  await expect(page.getByRole('article', { name: 'Hava durumu' })).toContainText('"Yokşehir" adında bir şehir bulunamadı.');
});

test('geçmiş tarihli geri sayım "Süre doldu" der ve negatif sayı göstermez', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+03:00'));

  await seed(page, [box({ type: 'countdown', title: 'Sınav', target: '2026-12-01T09:00', showProgress: true }, 4, 2)]);

  const article = page.getByRole('article', { name: 'Sınav' });
  await expect(article).toContainText('Süre doldu');
  await expect(article).not.toContainText(/[-−]\s*\d/);
  await expect(article.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
});

test('güncelleme beklerken hedef kutu silinirse yanıt sayfayı çökertmez', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const pending = await holdGemini(page);
  await seed(page, [box(todo('süt'))]);
  await saveKey(page);
  await say(page, 'listeme ekmek de gelsin');
  await expect.poll(() => pending.length).toBe(1);
  await chooseFromMenu(page, 'Yapılacaklar', 'Sil');
  await button(page, 'Evet, sil').click();

  await reply(pending[0]!, { action: 'update', targetId: 'kutu-todo', spec: todo('süt', 'ekmek') });

  await expect(page.getByRole('alert')).toContainText('Bu kutu artık yok.');
  await expect(articles(page)).toHaveCount(0);
  await expect(composer(page)).toBeEditable();
  expect(errors).toEqual([]);
});

/**
 * datetime-local'a klavyeyle 15.01.2027 09:30 yazar. Test Chromium'unun alan sırası ay, gün, yıl, saat,
 * dakika, ÖÖ/ÖS'tür ve değer tüm haneler dolunca oluşur. ÖÖ önce seçilip dakikaya dönülür; böylece
 * ilk dakika hanesinden sonra alanda geçerli ama yarım bir değer (09:03) durur.
 */
async function typeTarget(page: Page, field: Locator, atHalfMinute?: () => Promise<void>) {
  await field.focus();
  await page.keyboard.type('01152027');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('09');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('a');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('3');
  await expect(field).toHaveValue('2027-01-15T09:03');
  await atHalfMinute?.();
  await page.keyboard.press('0');
  await expect(field).toHaveValue('2027-01-15T09:30');
}

test('elle yazılan tarih duraklamada kaydedilmez, Enter ya da odak ayrılınca kaydedilir', async ({ page }) => {
  const countdown = (title: string) => ({ type: 'countdown', title, target: null, showProgress: false });
  await page.clock.install();
  await seed(page, [box(countdown('Sınav'), 4, 2), { ...box(countdown('Teslim'), 4, 2), id: 'kutu-teslim', x: 4 }]);
  const exam = page.getByRole('article', { name: 'Sınav' });
  const due = page.getByRole('article', { name: 'Teslim' });
  const examField = exam.getByLabel('Tarih ve saat');
  const dueField = due.getByLabel('Tarih ve saat');

  await typeTarget(page, examField, async () => {
    await page.clock.runFor(5_000);
    await expect(examField).toBeVisible();
  });
  await examField.press('Enter');
  await typeTarget(page, dueField);
  await composer(page).focus();

  await expect(exam).toContainText(/15 Ocak 2027.*09:30/);
  await expect(due).toContainText(/15 Ocak 2027.*09:30/);
});

test('girişte Enter ile hatalı gönderimde alan hatası role="alert" taşır', async ({ page }) => {
  await page.goto('/');
  const username = page.getByRole('textbox', { name: 'Kullanıcı adı' });
  await expect(username).toBeFocused();

  await username.press('Enter');

  await expect(page.getByRole('alert').filter({ hasText: 'Kullanıcı adını yaz.' })).toBeVisible();
});

test('ayar penceresinde boş anahtarla Enter alan hatasını role="alert" ile verir', async ({ page }) => {
  await register(page);
  await button(page, 'Yapay zekâ kapalı').click();
  const dialog = page.getByRole('dialog', { name: 'Yapay zekâ' });

  await dialog.getByLabel('Gemini API anahtarı').press('Enter');

  await expect(dialog.getByRole('alert')).toContainText('Anahtar boş olamaz');
});

test('390px genişlikte menüde yana taşıma yoktur, 1280px genişlikte dört yön de vardır', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await register(page);
  await create(page, MOVABLE);
  const item = (name: string) => page.getByRole('menuitem', { name, exact: true });

  await button(page, 'Not menüsü').click();

  await expect(item('Yukarı taşı')).toBeVisible();
  await expect(item('Aşağı taşı')).toBeVisible();
  await expect(item('Sola taşı')).toHaveCount(0);
  await expect(item('Sağa taşı')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await button(page, 'Not menüsü').click();
  for (const name of ['Yukarı taşı', 'Aşağı taşı', 'Sola taşı', 'Sağa taşı']) await expect(item(name)).toBeVisible();
});
