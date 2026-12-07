/**
 * The world SAGE-E lives in: time of day, sun and moon (computed locally), season and
 * live weather. Weather comes from Open-Meteo (free, no key, no sign-up); everything
 * else is offline maths. Location is estimated from the browser's time zone, so the
 * visitor never gets a location permission prompt.
 *
 * Test any combination with URL parameters, e.g.
 *   ?hour=21&weather=rain   ?season=winter&weather=snow   ?weather=clear&temp=36
 *   weather: clear | cloudy | fog | rain | storm | snow
 *   season:  spring | summer | monsoon | autumn | winter
 */

export type Weather = 'clear' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow';
export type Season = 'spring' | 'summer' | 'monsoon' | 'autumn' | 'winter';
export type Phase = 'night' | 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk';

export interface Habitat {
  phase: Phase;
  hour: number;
  /** Sun: position on screen (0–1) and altitude in degrees. */
  sun: { x: number; alt: number };
  /** Moon, only when it is actually above the horizon. */
  moon: { x: number; alt: number; fraction: number; phase: number } | null;
  season: Season;
  weather: Weather;
  temp: number | null;
  /** 0 = still … 1.5 = gale */
  wind: number;
  hot: boolean;
  cold: boolean;
  wet: boolean;
}

/** Set to false to stop the weather request entirely (seasons and sky still work). */
const LIVE_WEATHER = true;

// ---------------------------------------------------------------- astronomy
// Compact port of the well-known SunCalc formulas (Vladimir Agafonkin, BSD-2).
const rad = Math.PI / 180, dayMs = 864e5, J1970 = 2440588, J2000 = 2451545, obl = rad * 23.4397;
const toDays = (d: Date) => d.valueOf() / dayMs - 0.5 + J1970 - J2000;
const rightAscension = (l: number, b: number) => Math.atan2(Math.sin(l) * Math.cos(obl) - Math.tan(b) * Math.sin(obl), Math.cos(l));
const declination = (l: number, b: number) => Math.asin(Math.sin(b) * Math.cos(obl) + Math.cos(b) * Math.sin(obl) * Math.sin(l));
const azimuthOf = (H: number, phi: number, dec: number) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitudeOf = (H: number, phi: number, dec: number) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const sidereal = (d: number, lw: number) => rad * (280.16 + 360.9856235 * d) - lw;

function sunCoords(d: number) {
  const M = rad * (357.5291 + 0.98560028 * d);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}
function moonCoords(d: number) {
  const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(M) };
}
function sunPosition(date: Date, lat: number, lng: number) {
  const lw = rad * -lng, phi = rad * lat, d = toDays(date), c = sunCoords(d), H = sidereal(d, lw) - c.ra;
  return { az: azimuthOf(H, phi, c.dec), alt: altitudeOf(H, phi, c.dec) / rad };
}
function moonPosition(date: Date, lat: number, lng: number) {
  const lw = rad * -lng, phi = rad * lat, d = toDays(date), c = moonCoords(d), H = sidereal(d, lw) - c.ra;
  let h = altitudeOf(H, phi, c.dec);
  h += rad * 0.017 / Math.tan(h + rad * 10.26 / (h + rad * 5.1));
  return { az: azimuthOf(H, phi, c.dec), alt: h / rad };
}
function moonIllumination(date: Date) {
  const d = toDays(date), s = sunCoords(d), m = moonCoords(d), sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI };
}
/** Azimuth (from south, west positive) → horizontal screen position, looking towards the equator. */
const azToX = (az: number, lat: number) => {
  const a = lat >= 0 ? az : (az > 0 ? Math.PI - az : -Math.PI - az);
  return Math.min(0.94, Math.max(0.06, 0.5 + (a / Math.PI) * 0.55));
};

// ---------------------------------------------------------------- location
const TZ: Record<string, [number, number]> = {
  'Asia/Kolkata': [18.52, 73.86], 'Asia/Calcutta': [18.52, 73.86], 'Asia/Dubai': [25.2, 55.3], 'Asia/Karachi': [24.9, 67],
  'Asia/Dhaka': [23.8, 90.4], 'Asia/Singapore': [1.35, 103.8], 'Asia/Tokyo': [35.7, 139.7], 'Asia/Shanghai': [31.2, 121.5],
  'Europe/London': [51.5, -0.12], 'Europe/Berlin': [52.5, 13.4], 'Europe/Paris': [48.86, 2.35], 'Europe/Madrid': [40.4, -3.7],
  'America/New_York': [40.7, -74], 'America/Toronto': [43.65, -79.4], 'America/Chicago': [41.9, -87.6], 'America/Denver': [39.7, -105],
  'America/Los_Angeles': [34.05, -118.2], 'America/Sao_Paulo': [-23.5, -46.6], 'Australia/Sydney': [-33.9, 151.2], 'Africa/Johannesburg': [-26.2, 28],
};
function guessLocation() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old browser */ }
  if (TZ[tz]) return { lat: TZ[tz][0], lng: TZ[tz][1], tz };
  const lng = (-new Date().getTimezoneOffset() / 60) * 15;
  const south = /^(Australia|Pacific\/Auckland|America\/(Argentina|Santiago|Sao_Paulo)|Africa\/(Johannesburg|Harare))/.test(tz);
  return { lat: south ? -30 : 35, lng, tz };
}

function seasonFor(date: Date, lat: number, tz: string): Season {
  const m = date.getMonth();
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') {
    return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'summer' : m <= 8 ? 'monsoon' : 'autumn';
  }
  const mm = lat >= 0 ? m : (m + 6) % 12;
  return mm === 11 || mm <= 1 ? 'winter' : mm <= 4 ? 'spring' : mm <= 7 ? 'summer' : 'autumn';
}

// ---------------------------------------------------------------- weather
function codeToWeather(code: number): Weather {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 2) return 'cloudy';
  return 'clear';
}
interface Live { weather: Weather; temp: number; wind: number; at: number }
const CACHE = 'sage-e-weather';

async function fetchWeather(lat: number, lng: number): Promise<Live | null> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE) || 'null') as Live | null;
    if (cached && Date.now() - cached.at < 30 * 60e3) return cached;
  } catch { /* ignore */ }
  try {
    const ctl = new AbortController();
    const t = window.setTimeout(() => ctl.abort(), 6000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,weather_code,wind_speed_10m`;
    const res = await fetch(url, { signal: ctl.signal });
    window.clearTimeout(t);
    if (!res.ok) return null;
    const j = await res.json();
    const live: Live = { weather: codeToWeather(j.current.weather_code), temp: j.current.temperature_2m, wind: j.current.wind_speed_10m, at: Date.now() };
    try { sessionStorage.setItem(CACHE, JSON.stringify(live)); } catch { /* ignore */ }
    return live;
  } catch { return null; }
}

// ---------------------------------------------------------------- store
type Listener = () => void;
const listeners = new Set<Listener>();
const loc = guessLocation();
const params = new URLSearchParams(window.location.search);
let live: Live | null = null;
let state = compute();

function compute(): Habitat {
  const now = new Date();
  const qHour = params.get('hour');
  if (qHour !== null && !Number.isNaN(+qHour)) now.setHours(+qHour, 0, 0, 0);
  const hour = now.getHours() + now.getMinutes() / 60;
  const sun = sunPosition(now, loc.lat, loc.lng);
  const mp = moonPosition(now, loc.lat, loc.lng);
  const ill = moonIllumination(now);
  const morning = hour < 12;
  const phase: Phase =
    sun.alt < -10 ? 'night'
      : sun.alt < 8 ? (morning ? 'dawn' : 'dusk')
        : hour < 11 ? 'morning' : hour < 15 ? 'noon' : 'afternoon';
  const season = (params.get('season') as Season) || seasonFor(now, loc.lat, loc.tz);
  const weather = (params.get('weather') as Weather) || live?.weather || (season === 'monsoon' ? 'cloudy' : 'clear');
  const qTemp = params.get('temp');
  const temp = qTemp !== null ? +qTemp : live?.temp ?? null;
  const wet = weather === 'rain' || weather === 'storm';
  const daylight = phase === 'morning' || phase === 'noon' || phase === 'afternoon';
  const hot = !wet && weather !== 'snow' && (temp !== null ? temp >= 30 : season === 'summer' && weather === 'clear' && daylight);
  const cold = weather === 'snow' || season === 'winter' || (temp !== null && temp <= 14);
  const wind = Math.min(1.5, 0.35 + (live ? live.wind / 30 : 0.2) + (weather === 'storm' ? 0.6 : wet ? 0.2 : 0));
  return {
    phase, hour,
    sun: { x: azToX(sun.az, loc.lat), alt: sun.alt },
    moon: mp.alt > 0 ? { x: azToX(mp.az, loc.lat), alt: mp.alt, fraction: ill.fraction, phase: ill.phase } : null,
    season, weather, temp, wind, hot, cold, wet,
  };
}

function update() {
  state = compute();
  listeners.forEach((l) => l());
}

let started = false;
function start() {
  if (started) return;
  started = true;
  window.setInterval(update, 60e3);
  if (LIVE_WEATHER && !params.get('weather')) {
    const pull = () => fetchWeather(loc.lat, loc.lng).then((w) => { if (w) { live = w; update(); } });
    void pull();
    window.setInterval(pull, 30 * 60e3);
  }
}

export const habitat = {
  subscribe(l: Listener) { start(); listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => state,
};
