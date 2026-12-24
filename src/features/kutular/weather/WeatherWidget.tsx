import { useEffect, useState } from 'react';
import type { BodyProps } from '../types';
import { cachedForecast, fetchForecast, type Forecast } from './api';
import { describeWeather } from './conditions';
import './weather.css';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not-found' }
  | { status: 'success'; forecast: Forecast };

const weekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' });
const degrees = (value: number) => `${Math.round(value)}°`;

function initialState(city: string): State {
  const forecast = cachedForecast(city);
  return forecast ? { status: 'success', forecast } : { status: 'loading' };
}

const mentions = (title: string, name: string) => title.toLocaleLowerCase('tr').includes(name.toLocaleLowerCase('tr'));

function Weather({ city, title }: { city: string; title: string }) {
  const [state, setState] = useState<State>(() => initialState(city));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cachedForecast(city)) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchForecast(city, controller.signal).then(
      (forecast) => {
        if (controller.signal.aborted) return;
        setState(forecast ? { status: 'success', forecast } : { status: 'not-found' });
      },
      () => !controller.signal.aborted && setState({ status: 'error' }),
    );
    return () => controller.abort();
  }, [city, attempt]);

  if (state.status === 'loading') {
    return (
      <div className="weather-skeleton" aria-busy="true">
        <span className="visually-hidden">Hava durumu yükleniyor</span>
        <span className="skeleton" />
        <span className="skeleton" />
      </div>
    );
  }
  if (state.status === 'not-found') return <p className="kutu-durum">"{city}" adında bir şehir bulunamadı.</p>;
  if (state.status === 'error') {
    return (
      <div className="kutu-durum">
        <p>Hava durumu alınamadı.</p>
        <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
          Tekrar dene
        </button>
      </div>
    );
  }

  const { place, current, daily } = state.forecast;
  const { label, Icon } = describeWeather(current.weather_code);
  // Başlık şehri söylüyorsa ikinci kez yazılmaz.
  const named = mentions(title, city) || mentions(title, place);
  return (
    <div className="weather">
      <div className="weather-now">
        <p className="weather-degrees">{degrees(current.temperature_2m)}</p>
        <p className="weather-label">
          <Icon aria-hidden />
          <b>{label}</b>
          {!named && <span>{place}</span>}
        </p>
      </div>
      <ul className="weather-days">
        {daily.time.slice(1, 4).map((day, index) => {
          const condition = describeWeather(daily.weather_code[index + 1]!);
          return (
            <li key={day}>
              <span>{weekday.format(new Date(day))}</span>
              <condition.Icon aria-label={condition.label} role="img" />
              <b>{degrees(daily.temperature_2m_max[index + 1]!)}</b>
              <span>{degrees(daily.temperature_2m_min[index + 1]!)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function WeatherWidget({ spec }: BodyProps<'weather'>) {
  // Şehir değişince durum baştan kurulur.
  return <Weather key={spec.city} city={spec.city} title={spec.title} />;
}
