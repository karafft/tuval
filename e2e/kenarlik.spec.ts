import type { Locator, Page } from '@playwright/test';
import { button, chooseFromMenu, composer, create, expect, register, say, test } from './helpers';

/** Öğede ve onu saran kutularda görünen kenarlık, çerçeve ya da halka. */
const visibleFrames = (locator: Locator) =>
  locator.evaluate((element) => {
    const clear = (color: string) => /^rgba\(.*, 0\)$/.test(color) || color === 'transparent';
    const found: string[] = [];
    for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      const name = `${node.tagName.toLowerCase()}.${node.className}`;
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        if (style[`border${side}Style`] !== 'none' && style[`border${side}Width`] !== '0px' && !clear(style[`border${side}Color`])) {
          found.push(`${name} border-${side}`);
        }
      }
      if (style.outlineStyle !== 'none' && style.outlineWidth !== '0px' && !clear(style.outlineColor)) found.push(`${name} outline`);
      if (/ 0px 0px 0px [1-9]/.test(style.boxShadow)) found.push(`${name} halka`);
    }
    return found;
  });

async function clickAndCheck(locator: Locator) {
  await locator.click();
  expect(await visibleFrames(locator)).toEqual([]);
}

const look = (locator: Locator) =>
  locator.evaluate((element) => {
    const { backgroundColor, color } = getComputedStyle(element);
    return `${backgroundColor} ${color}`;
  });

/** Klavyeyle gelen odak dolguyla belli olur; geçiş bitene kadar beklenir. */
async function expectKeyboardFocusVisible(page: Page, locator: Locator) {
  const before = await look(locator);
  await locator.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(locator).toBeFocused();
  await expect.poll(() => look(locator)).not.toBe(before);
  expect(await visibleFrames(locator)).toEqual([]);
}

test('giriş alanlarına ve hatalı alana tıklayınca kenarlık çıkmaz', async ({ page }) => {
  await page.goto('/');

  await clickAndCheck(page.getByRole('textbox', { name: 'Kullanıcı adı' }));
  await clickAndCheck(page.getByLabel('Parola', { exact: true }));
  await button(page, 'Giriş yap').click();
  await expect(page.getByRole('alert').first()).toBeVisible();

  expect(await visibleFrames(page.getByRole('textbox', { name: 'Kullanıcı adı' }))).toEqual([]);
});

test('söz satırı, hata kutusu ve anahtar alanı kenarlıksızdır', async ({ page }) => {
  await register(page);

  await clickAndCheck(composer(page));
  await say(page, 'bana bir şiir oku');
  expect(await visibleFrames(page.getByRole('alert'))).toEqual([]);
  await button(page, 'Yapay zekâ kapalı').click();
  await clickAndCheck(page.getByLabel('Gemini API anahtarı'));
});

test('kutu içindeki alanlar, menü ve pencere kenarlıksızdır', async ({ page }) => {
  await register(page);
  await create(page, 'liste: süt, ekmek');
  await create(page, 'Not al: hocaya yaz');
  await create(page, 'geri sayım koy');

  await clickAndCheck(page.getByRole('textbox', { name: 'Yeni madde' }));
  await clickAndCheck(page.getByRole('textbox', { name: 'Not metni' }));
  await clickAndCheck(page.locator('.countdown-pick input'));
  await button(page, 'Not menüsü').click();
  expect(await visibleFrames(page.getByRole('menuitem', { name: 'Büyüt' }))).toEqual([]);
  await page.keyboard.press('Escape');
  await chooseFromMenu(page, 'Not', 'Sil');
  expect(await visibleFrames(button(page, 'Vazgeç'))).toEqual([]);
});

test('klavyeyle odaklanan kutu menüsü düğmesinde simge dolgudan ayrışır', async ({ page }) => {
  await register(page);
  await create(page, 'Not al: hocaya yaz');
  const trigger = button(page, 'Not menüsü');
  const colors = () => trigger.evaluate((element) => {
    const { backgroundColor, color } = getComputedStyle(element);
    return [backgroundColor, color];
  });

  await trigger.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');

  await expect(trigger).toBeFocused();
  await expect.poll(colors).toEqual(['rgb(20, 24, 26)', 'rgb(250, 251, 251)']);
});

test('klavyeyle odaklanan düğme kenarlıkla değil dolguyla belli olur', async ({ page }) => {
  await register(page);

  await expectKeyboardFocusVisible(page, button(page, 'Çıkış'));
  await expectKeyboardFocusVisible(page, button(page, 'Yapay zekâ kapalı'));
  await say(page, 'Not al: hocaya yaz');
  await expectKeyboardFocusVisible(page, button(page, 'Hayır'));
  await expectKeyboardFocusVisible(page, button(page, 'Evet, sakla'));
});
