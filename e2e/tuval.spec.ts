import type { Page } from '@playwright/test';
import {
  accept, articles, button, chooseFromMenu, composer, create, currentUserId, expect, expectSameBox, PASSWORD,
  register, say, stableBox, test,
} from './helpers';

const COUNTDOWN = '15 Ocak 2027 için geri sayım';

async function dragBy(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
  await page.mouse.up();
}

test('yeni hesap boş tuvalle açılır', async ({ page }) => {
  await register(page);

  await expect(page.getByRole('region', { name: 'Tuval' })).toBeVisible();
  await expect(articles(page)).toHaveCount(0);
  await expect(button(page, 'Çıkış')).toBeVisible();
});

test('ikinci kullanıcı birincinin kutusunu görmez, birinci kendi kutusunu geri bulur', async ({ page }) => {
  await register(page, 'ayşe');
  await create(page, 'Not al: hocaya yaz');
  await button(page, 'Çıkış').click();

  await register(page, 'mehmet');
  await expect(articles(page)).toHaveCount(0);
  await create(page, 'liste: süt, ekmek');
  await button(page, 'Çıkış').click();
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill('ayşe');
  await page.getByLabel('Parola', { exact: true }).fill(PASSWORD);
  await button(page, 'Giriş yap').click();

  await expect(articles(page)).toHaveCount(1);
  await expect(articles(page)).toHaveAttribute('data-widget-type', 'note');
});

test('yanlış parola uyarı gösterir ve tuvali açmaz', async ({ page }) => {
  await register(page);
  await button(page, 'Çıkış').click();

  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill('deneme');
  await page.getByLabel('Parola', { exact: true }).fill('yanlis-parola');
  await button(page, 'Giriş yap').click();

  await expect(page.getByRole('alert')).toContainText('hatalı');
  await expect(composer(page)).toHaveCount(0);
});

test('istek önizleme olur, Evet denince yenilemeden sonra aynı kutu durur', async ({ page }) => {
  await register(page);

  await say(page, COUNTDOWN);
  const preview = articles(page);
  await expect(preview).toHaveAttribute('data-preview', 'true');
  await expect(preview).toContainText('Saklayayım mı?');
  const id = await preview.getAttribute('data-widget-id');
  await accept(page);
  await page.reload();

  await expect(articles(page)).toHaveCount(1);
  await expect(articles(page)).toHaveAttribute('data-widget-type', 'countdown');
  expect(id).not.toBeNull();
  await expect(page.getByRole('article', { name: 'Geri sayım' })).toBeVisible();
});

test('Hayır denen kutu yenilemeden önce de sonra da yoktur', async ({ page }) => {
  await register(page);
  await say(page, 'liste: süt, ekmek');

  await button(page, 'Hayır').click();

  await expect(articles(page)).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toBeVisible();
  await expect(articles(page)).toHaveCount(0);
});

test('anlaşılmayan cümle yeniden deneme düğmesi olmadan açıklanır ve cümle korunur', async ({ page }) => {
  await register(page);

  await say(page, 'bana bir şiir oku');

  await expect(page.getByRole('alert')).toContainText('anlayamadım');
  await expect(button(page, 'Tekrar dene')).toHaveCount(0);
  await expect(composer(page)).toHaveValue('bana bir şiir oku');
  await expect(articles(page)).toHaveCount(0);
});

test('fareyle sürüklenen kutu yenilemeden sonra aynı yerdedir', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  const article = articles(page);
  const start = await stableBox(article);
  const strip = (await article.locator('.kutu-tutamak').boundingBox())!;

  await dragBy(page, { x: strip.x + 20, y: strip.y + strip.height / 2 }, 420, 260);
  const moved = await stableBox(article);
  await page.reload();

  expect(moved.x).toBeGreaterThan(start.x + 200);
  expect(moved.y).toBeGreaterThan(start.y + 100);
  await expectSameBox(article, moved);
});

test('köşeden boyutlandırılan kutu yenilemeden sonra aynı boyuttadır', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  const article = articles(page);
  const start = await stableBox(article);
  await article.hover();
  const handle = (await page.locator('.react-resizable-handle').boundingBox())!;

  await dragBy(page, { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, 300, 180);
  const resized = await stableBox(article);
  await page.reload();

  expect(resized.width).toBeGreaterThan(start.width + 150);
  expect(resized.height).toBeGreaterThan(start.height + 60);
  await expectSameBox(article, resized);
});

test('İyileştir ile eklenen ilerleme çubuğu Hayır denince gider, Evet denince kalır', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  const bar = articles(page).getByRole('progressbar');

  await chooseFromMenu(page, 'Geri sayım', 'İyileştir');
  await expect(composer(page)).toBeFocused();
  await expect(page.getByText('Geri sayım için')).toBeVisible();
  await expect(button(page, 'Bağı kaldır')).toBeVisible();
  await say(page, 'ilerleme çubuğu ekle');
  await expect(bar).toBeVisible();
  await button(page, 'Hayır').click();
  await expect(bar).toHaveCount(0);
  await expect(articles(page)).toHaveCount(1);

  await chooseFromMenu(page, 'Geri sayım', 'İyileştir');
  await say(page, 'ilerleme çubuğu ekle');
  await accept(page);
  await page.reload();

  await expect(articles(page)).toHaveCount(1);
  await expect(bar).toBeVisible();
});

test('Geçmiş, kutuyu oluşturan cümleyi gösterir', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);

  await chooseFromMenu(page, 'Geri sayım', 'Geçmiş');

  await expect(page.getByText(COUNTDOWN)).toBeVisible();
});

test('onaylanan silme Geri al ile geri döner', async ({ page }) => {
  await register(page);
  await create(page, 'Not al: hocaya yaz');

  await chooseFromMenu(page, 'Not', 'Sil');
  await button(page.getByRole('alertdialog', { name: 'Silinsin mi?' }), 'Evet, sil').click();
  await expect(articles(page)).toHaveCount(0);
  await button(page.getByRole('status'), 'Geri al').click();
  await page.reload();

  await expect(articles(page)).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Not metni' })).toHaveValue(/hocaya yaz/i);
});

test('silme onayında Vazgeç kutuyu korur, Evet kalıcı olarak siler', async ({ page }) => {
  await register(page);
  await create(page, 'Not al: hocaya yaz');
  const dialog = page.getByRole('alertdialog', { name: 'Silinsin mi?' });

  await chooseFromMenu(page, 'Not', 'Sil');
  await button(dialog, 'Vazgeç').click();
  await expect(dialog).toBeHidden();
  await expect(articles(page)).toHaveCount(1);

  await chooseFromMenu(page, 'Not', 'Sil');
  await button(dialog, 'Evet, sil').click();
  await page.reload();

  await expect(composer(page)).toBeVisible();
  await expect(articles(page)).toHaveCount(0);
});

test('kutu yalnızca klavyeyle menüden taşınır ve odak menü düğmesine döner', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  const article = articles(page);
  const start = await stableBox(article);
  const trigger = button(page, 'Geri sayım menüsü');

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'İyileştir', exact: true })).toBeFocused();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Sağa taşı', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(trigger).toBeFocused();
  // Yeni konum birkaç kare sonra uygulanır; stableBox hemen çağrılırsa eski konumu okuyabilir.
  await expect.poll(async () => (await article.boundingBox())!.x).toBeGreaterThan(start.x + 40);
  const moved = await stableBox(article);
  await page.reload();
  await expectSameBox(article, moved);
});

test('menüden taşıma Geri al ile eski konuma döner', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  const article = articles(page);
  const start = await stableBox(article);

  await chooseFromMenu(page, 'Geri sayım', 'Aşağı taşı');
  await expect.poll(async () => (await article.boundingBox())!.y).toBeGreaterThan(start.y + 20);
  await button(page.getByRole('status'), 'Geri al').click();

  await expectSameBox(article, start);
});

test('çıkış yapıp tekrar girince kutular durur', async ({ page }) => {
  await register(page);
  await create(page, 'Not al: hocaya yaz');
  await create(page, 'liste: süt, ekmek');

  await button(page, 'Çıkış').click();
  await expect(articles(page)).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill('deneme');
  await page.getByLabel('Parola', { exact: true }).fill(PASSWORD);
  await button(page, 'Giriş yap').click();

  await expect(articles(page)).toHaveCount(2);
});

test('bozuk kayıt sayfayı çökertmez ve yeni kutu eklenebilir', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await register(page);
  const userId = await currentUserId(page);
  await page.evaluate((id) => localStorage.setItem(`tuval:kutular:${id}`, '{bozuk'), userId);

  await page.reload();
  await expect(composer(page)).toBeVisible();
  await expect(articles(page)).toHaveCount(0);
  await create(page, 'Not al: hocaya yaz');

  expect(errors).toEqual([]);
});

test('işaretlenen ve eklenen yapılacaklar yenilemeden sonra kalır', async ({ page }) => {
  await register(page);
  await create(page, 'liste: süt, ekmek');

  await page.getByRole('checkbox', { name: 'süt' }).check();
  const input = page.getByRole('textbox', { name: 'Yeni madde' });
  await input.fill('yumurta');
  await input.press('Enter');
  await page.reload();

  await expect(page.getByRole('checkbox', { name: 'süt' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'ekmek' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'yumurta' })).not.toBeChecked();
});

test('tarihsiz geri sayım tarih sorar ve seçilen tarih kalıcı olur', async ({ page }) => {
  await register(page);
  await create(page, 'Tatil için geri sayım');
  const field = page.getByLabel('Tarih ve saat');
  await expect(field).toBeVisible();

  await field.fill('2030-06-01T10:00');
  await expect(field).toHaveCount(0);
  await page.reload();

  await expect(articles(page)).toHaveCount(1);
  await expect(field).toHaveCount(0);
});

test('390px genişlikte yatay taşma olmaz ve kutular tek sütunda dizilir', async ({ page }) => {
  await register(page);
  await create(page, COUNTDOWN);
  await create(page, 'liste: süt, ekmek');
  await create(page, 'Not al: hocaya yaz');

  await page.setViewportSize({ width: 390, height: 844 });

  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect
    .poll(async () => {
      const boxes = await Promise.all((await articles(page).all()).map((article) => article.boundingBox()));
      const sorted = boxes.map((box) => box!).sort((a, b) => a.y - b.y);
      return sorted.every((box, i) => {
        const previous = sorted[i - 1];
        const aligned = Math.abs(box.x - sorted[0]!.x) <= 1 && Math.abs(box.width - sorted[0]!.width) <= 1;
        const fits = box.x >= 0 && box.x + box.width <= 390 && box.width > 300;
        return aligned && fits && (!previous || box.y >= previous.y + previous.height - 1);
      });
    })
    .toBe(true);
});
