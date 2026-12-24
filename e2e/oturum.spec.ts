import { writeFile } from 'node:fs/promises';
import { articles, button, composer, create, expect, PASSWORD, register, test } from './helpers';

test.describe('oturum', () => {
  test('çıkıştan sonra tuval açılmaz, doğru parolayla aynı kutu geri gelir', async ({ page, browser }) => {
    await register(page, 'ayse');
    await create(page, 'Not al: yalnızca bana ait');
    await button(page, 'Çıkış').click();

    await page.reload();
    await expect(composer(page)).toHaveCount(0);
    await page.goBack().catch(() => null);
    await page.goto('/');
    await expect(composer(page)).toHaveCount(0);

    const name = page.getByRole('textbox', { name: 'Kullanıcı adı' });
    const password = page.getByLabel('Parola', { exact: true });
    await name.fill('ayse');
    await password.fill('yanlis-parola');
    await button(page, 'Giriş yap').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(composer(page)).toHaveCount(0);

    await password.fill(PASSWORD);
    await button(page, 'Giriş yap').click();
    await expect(articles(page)).toHaveCount(1);

    if (process.env.KATI_EVIDENCE) {
      const evidence = {
        run_id: process.env.KATI_RUN_ID,
        client: `${browser.browserType().name()} ${browser.version()}`,
        flow: 'kayıt, çıkış, yenileme, yanlış parola, doğru parola',
      };
      await writeFile(process.env.KATI_EVIDENCE, JSON.stringify(evidence));
    }
  });
});

test.describe('gizlilik', () => {
  test('ikinci hesap ilk hesabın kutusunu ve anahtarını görmez', async ({ page }) => {
    await register(page, 'ayse');
    await create(page, 'Not al: sentetik-gizli-not');
    const engine = page.getByRole('button', { name: /^Yapay zekâ (açık|kapalı)$/ });
    await engine.click();
    await page.getByLabel('Gemini API anahtarı', { exact: true }).fill('sentetik-anahtar');
    await button(page, 'Anahtarı kaydet').click();
    await expect(engine).toHaveText('Yapay zekâ açık');
    await button(page, 'Çıkış').click();

    await register(page, 'fatma');
    await expect(articles(page)).toHaveCount(0);
    await expect(page.getByText('sentetik-gizli-not')).toHaveCount(0);
    await expect(engine).toHaveText('Yapay zekâ kapalı');
  });

  test('parola tarayıcıda düz metin olarak saklanmaz', async ({ page }) => {
    await register(page, 'ayse');
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    expect(stored).toContain('ayse');
    expect(stored).not.toContain(PASSWORD);
  });
});
