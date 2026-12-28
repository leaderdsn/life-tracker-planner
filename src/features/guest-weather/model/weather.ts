export type WeatherPlace = {
  id: number
  name: string
  region: string
  country: string
  latitude: number
  longitude: number
}

export type CurrentWeather = { temperature: number; precipitation: number; code: number; isDay: boolean }

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

export function isWeatherPlace(value: unknown): value is WeatherPlace {
  if (!value || typeof value !== 'object') return false
  const place = value as Partial<WeatherPlace>
  return finite(place.id) && typeof place.name === 'string' && Boolean(place.name.trim()) &&
    typeof place.region === 'string' && typeof place.country === 'string' &&
    finite(place.latitude) && Math.abs(place.latitude) <= 90 && finite(place.longitude) && Math.abs(place.longitude) <= 180
}

export function placeLabel(place: WeatherPlace): string {
  return [...new Set([place.name, place.region, place.country].filter(Boolean))].join(', ')
}

async function request(url: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Погодный сервис недоступен')
  return response.json()
}

export async function searchWeatherPlaces(name: string, signal: AbortSignal): Promise<WeatherPlace[]> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.search = new URLSearchParams({ name, count: '8', language: 'ru', format: 'json' }).toString()
  const data = await request(url, signal) as { results?: unknown } | null
  if (!Array.isArray(data?.results)) return []
  return data.results.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const raw = item as Record<string, unknown>
    const place = { id: raw.id, name: raw.name, region: typeof raw.admin1 === 'string' ? raw.admin1 : '',
      country: typeof raw.country === 'string' ? raw.country : '', latitude: raw.latitude, longitude: raw.longitude }
    return isWeatherPlace(place) ? [place] : []
  })
}

export async function loadCurrentWeather(place: WeatherPlace, signal: AbortSignal): Promise<CurrentWeather> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude),
    current: 'temperature_2m,precipitation,weather_code,is_day', timezone: 'auto' }).toString()
  const data = await request(url, signal) as { current?: Record<string, unknown> } | null
  const current = data?.current
  if (!current || !finite(current.temperature_2m) || !finite(current.precipitation) || !finite(current.weather_code)) {
    throw new Error('Нет данных о погоде')
  }
  return { temperature: current.temperature_2m, precipitation: current.precipitation, code: current.weather_code, isDay: current.is_day !== 0 }
}

export function weatherAppearance(code: number, isDay: boolean): { label: string; icon: string } {
  if (code === 0) return { label: 'Ясно', icon: isDay ? 'pi-sun' : 'pi-moon' }
  if (code === 1 || code === 2) return { label: 'Переменная облачность', icon: 'pi-cloud' }
  if (code === 3) return { label: 'Пасмурно', icon: 'pi-cloud' }
  if (code === 45 || code === 48) return { label: 'Туман', icon: 'pi-cloud' }
  if ([51, 53, 55].includes(code)) return { label: 'Морось', icon: 'pi-cloud' }
  if ([56, 57, 66, 67].includes(code)) return { label: 'Ледяные осадки', icon: 'pi-cloud' }
  if ([61, 63, 65].includes(code)) return { label: 'Дождь', icon: 'pi-cloud' }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Снег', icon: 'pi-cloud' }
  if ([80, 81, 82].includes(code)) return { label: 'Ливень', icon: 'pi-cloud' }
  if ([95, 96, 99].includes(code)) return { label: code === 95 ? 'Гроза' : 'Гроза с градом', icon: 'pi-bolt' }
  return { label: 'Нет описания', icon: 'pi-cloud' }
}
