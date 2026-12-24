import { z } from 'zod';

const geocodingSchema = z.object({
  results: z.array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() })).optional(),
});

const forecastSchema = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number() }),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
  }),
});

export type Forecast = { place: string } & z.infer<typeof forecastSchema>;

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; forecast: Forecast }>();

export const cachedForecast = (city: string): Forecast | null => {
  const hit = cache.get(city);
  return hit && Date.now() - hit.at < CACHE_MS ? hit.forecast : null;
};

async function getJson<T>(url: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Open-Meteo ${response.status}`);
  return schema.parse(await response.json());
}

/** Şehir bulunamazsa `null`. */
export async function fetchForecast(city: string, signal: AbortSignal): Promise<Forecast | null> {
  const search = new URLSearchParams({ name: city, count: '1', language: 'tr', format: 'json' });
  const found = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${search}`, geocodingSchema, signal);
  const place = found.results?.[0];
  if (!place) return null;

  const query = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '4',
  });
  const data = await getJson(`https://api.open-meteo.com/v1/forecast?${query}`, forecastSchema, signal);
  const forecast = { place: place.name, ...data };
  cache.set(city, { at: Date.now(), forecast });
  return forecast;
}
