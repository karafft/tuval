import { expect, test as base, type Locator, type Page } from '@playwright/test';

export { expect };

export const PASSWORD = 'gizli-parola-1';

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify(body),
});

const DAYS = Array.from({ length: 7 }, (_, i) => `2026-12-${24 + i}`);
const week = (value: number) => DAYS.map(() => value);

const GEOCODING = {
  results: [{ id: 323786, name: 'Ankara', latitude: 39.93, longitude: 32.86, country: 'Türkiye', country_code: 'TR', admin1: 'Ankara', timezone: 'Europe/Istanbul' }],
};

const FORECAST = {
  latitude: 39.93,
  longitude: 32.86,
  timezone: 'Europe/Istanbul',
  utc_offset_seconds: 10800,
  current: { time: '2026-12-24T12:00', interval: 900, temperature_2m: 4, apparent_temperature: 1, relative_humidity_2m: 70, weather_code: 3, wind_speed_10m: 8, precipitation: 0, is_day: 1 },
  current_units: { temperature_2m: '°C', apparent_temperature: '°C', relative_humidity_2m: '%', wind_speed_10m: 'km/h', precipitation: 'mm' },
  daily: { time: DAYS, weather_code: week(3), temperature_2m_max: week(6), temperature_2m_min: week(-2), precipitation_probability_max: week(20), precipitation_sum: week(0) },
  hourly: { time: ['2026-12-24T12:00'], temperature_2m: [4], weather_code: [3], precipitation_probability: [20] },
};

/** Her testte dış ağ kapalıdır; Open-Meteo sabit yanıt verir. */
export const test = base.extend<{ network: void }>({
  network: [
    async ({ context }, use) => {
      await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
      await context.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill(json(GEOCODING)));
      await context.route('https://api.open-meteo.com/**', (route) => route.fulfill(json(FORECAST)));
      await use();
    },
    { auto: true },
  ],
});

export const articles = (page: Page) => page.getByRole('region', { name: 'Tuval' }).getByRole('article');
export const composer = (page: Page) => page.getByRole('textbox', { name: 'Ne istiyorsun?' });
export const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });

export async function register(page: Page, username = 'deneme'): Promise<void> {
  await page.goto('/');
  await button(page, 'Hesabın yok mu? Oluştur').click();
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill(username);
  await page.getByLabel('Parola', { exact: true }).fill(PASSWORD);
  await button(page, 'Hesap oluştur').click();
  await expect(composer(page)).toBeVisible();
}

export async function say(page: Page, sentence: string): Promise<void> {
  await composer(page).fill(sentence);
  await composer(page).press('Enter');
}

export async function accept(page: Page): Promise<void> {
  await button(page, 'Evet, sakla').click();
  await expect(page.locator('[data-preview="true"]')).toHaveCount(0);
}

export async function create(page: Page, sentence: string): Promise<void> {
  const before = await articles(page).count();
  await say(page, sentence);
  await accept(page);
  await expect(articles(page)).toHaveCount(before + 1);
}

export async function chooseFromMenu(page: Page, title: string, item: string): Promise<void> {
  await button(page, `${title} menüsü`).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

/** Geçiş animasyonu bittikten sonraki konum ve boyut. */
export async function stableBox(locator: Locator) {
  const handle = await locator.elementHandle();
  await handle!.waitForElementState('stable');
  return (await locator.boundingBox())!;
}

export async function expectSameBox(locator: Locator, expected: { x: number; y: number; width: number; height: number }) {
  await expect
    .poll(async () => {
      const box = await locator.boundingBox();
      if (!box) return Number.POSITIVE_INFINITY;
      return Math.max(...(['x', 'y', 'width', 'height'] as const).map((key) => Math.abs(box[key] - expected[key])));
    })
    .toBeLessThanOrEqual(1);
}

export async function currentUserId(page: Page): Promise<string> {
  const id = await page.evaluate(() => localStorage.getItem('tuval:oturum'));
  expect(id).not.toBeNull();
  return id!;
}
