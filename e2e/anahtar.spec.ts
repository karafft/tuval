import { button, expect, register, test } from './helpers';

const FIELD = 'Gemini API anahtarı';

test('yapıştırılan anahtar ayrıca kaydet demeden saklanır ve yenilemede kalır', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await register(page);
  await page.evaluate(() => navigator.clipboard.writeText(' sentetik-anahtar\n'));
  await button(page, 'Yapay zekâ kapalı').click();
  await page.getByLabel(FIELD, { exact: true }).press('ControlOrMeta+v');
  await expect(button(page, 'Yapay zekâ açık')).toBeVisible();
  await page.reload();
  await expect(button(page, 'Yapay zekâ açık')).toBeVisible();
});

for (const way of ['Kapat', 'Escape']) {
  test(`yazılmış anahtar ${way} ile kapatınca kaybolmaz`, async ({ page }) => {
    await register(page);
    await button(page, 'Yapay zekâ kapalı').click();
    await page.getByLabel(FIELD, { exact: true }).fill('sentetik-anahtar');
    if (way === 'Kapat') await button(page, 'Kapat').click();
    else await page.keyboard.press('Escape');
    await expect(button(page, 'Yapay zekâ açık')).toBeVisible();
  });
}

test('boş alan kapatılınca anahtar oluşmaz', async ({ page }) => {
  await register(page);
  await button(page, 'Yapay zekâ kapalı').click();
  await button(page, 'Kapat').click();
  await expect(button(page, 'Yapay zekâ kapalı')).toBeVisible();
});
