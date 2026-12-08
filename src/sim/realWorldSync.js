/**
 * Real-World Synchronization Module (Suzhou 31.3114°N, 120.6313°E)
 * - Astronomical solar elevation & azimuth calculator
 * - Suzhou seasonal palette selector (spring / summer / autumn / winter)
 * - Live Open-Meteo current weather fetcher (15-min refresh, 5s timeout, offline fallback)
 * - Manual weather override selector (auto / clear / cloudy / rain / heavy_rain / fog / snow)
 */

export const SUZHOU_COORDS = {
  lat: 31.3114,
  lon: 120.6313,
  name: '苏州市姑苏区（干将东路·平江实验）',
};

export const WEATHER_MODES = {
  auto: { id: 'auto', label: '苏州实况', icon: '📡' },
  clear: { id: 'clear', label: '晴朗微风', icon: '☀', precip: 'none', wetness: 0.0, windSpeed: 8 },
  cloudy: { id: 'cloudy', label: '多云阴天', icon: '☁', precip: 'none', wetness: 0.08, windSpeed: 11 },
  rain: { id: 'rain', label: '江南细雨', icon: '🌧', precip: 'rain', wetness: 0.72, windSpeed: 14 },
  heavy_rain: { id: 'heavy_rain', label: '雷阵大雨', icon: '⛈', precip: 'heavy_rain', wetness: 0.96, windSpeed: 24 },
  fog: { id: 'fog', label: '古城晨雾', icon: '🌫', precip: 'fog', wetness: 0.35, windSpeed: 5 },
  snow: { id: 'snow', label: '姑苏瑞雪', icon: '❄', precip: 'snow', wetness: 0.45, windSpeed: 12 },
};

const SEASON_TEMP_BASE = [5, 7, 12, 18, 23, 27, 31, 30, 25, 19, 13, 7];

export function getSeasonFromDate(date = new Date()) {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function getSuzhouDateParts(date = new Date()) {
  // Use Asia/Shanghai offset (+08:00) consistently regardless of host timezone
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const bj = new Date(utcMs + 8 * 3600000);
  return {
    date: bj,
    year: bj.getFullYear(),
    month: bj.getMonth() + 1,
    day: bj.getDate(),
    weekday: bj.getDay(), // 0 Sun .. 6 Sat
    minutes: bj.getHours() * 60 + bj.getMinutes() + bj.getSeconds() / 60,
    dateStr: `${bj.getFullYear()}-${String(bj.getMonth() + 1).padStart(2, '0')}-${String(bj.getDate()).padStart(2, '0')}`,
  };
}

/**
 * Computes solar elevation & azimuth angles (degrees) for Suzhou.
 */
export function computeSolarFor(date = new Date(), overrideMinutes = null) {
  const { date: bj, minutes } = getSuzhouDateParts(date);
  const startOfYear = new Date(bj.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((bj - startOfYear) / 86400000) + 1;

  const useMin = typeof overrideMinutes === 'number' ? overrideMinutes : minutes;
  const hour = useMin / 60;

  const latRad = (SUZHOU_COORDS.lat * Math.PI) / 180;
  // Approximate solar declination & equation of time (radians)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (hour - 12) / 24);
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma);

  const eqTimeMin =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const trueSolarMin = useMin + eqTimeMin + 4 * (SUZHOU_COORDS.lon - 120.0);
  const hourAngleRad = (((trueSolarMin / 4) - 180) * Math.PI) / 180;

  const sinAlt =
    Math.sin(latRad) * Math.sin(decl) +
    Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngleRad);
  const elevRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const sunElevationDeg = (elevRad * 180) / Math.PI;

  const cosAz =
    (Math.sin(decl) - Math.sin(latRad) * sinAlt) /
    (Math.max(0.0001, Math.cos(latRad) * Math.cos(elevRad)));
  let azDeg = (Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180) / Math.PI;
  if (hourAngleRad > 0) azDeg = 360 - azDeg;

  return {
    sunElevationDeg: Number(sunElevationDeg.toFixed(1)),
    sunAzimuthDeg: Number(azDeg.toFixed(1)),
  };
}

function mapWmoCodeToCondition(code, precipMm = 0) {
  if (code === 0 || code === 1) return { condition: 'clear', label: '晴朗', icon: '☀', precip: 'none', wetness: 0.0 };
  if (code === 2 || code === 3) return { condition: 'cloudy', label: '多云', icon: '☁', precip: 'none', wetness: 0.08 };
  if (code === 45 || code === 48) return { condition: 'fog', label: '晨雾', icon: '🌫', precip: 'fog', wetness: 0.35 };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: '降雪', icon: '❄', precip: 'snow', wetness: 0.45 };
  }
  if (code >= 95 || code === 65 || code === 82 || precipMm >= 6) {
    return { condition: 'heavy_rain', label: '大雨', icon: '⛈', precip: 'heavy_rain', wetness: 0.96 };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 81) || precipMm > 0) {
    return { condition: 'rain', label: '细雨', icon: '🌧', precip: 'rain', wetness: 0.72 };
  }
  return { condition: 'cloudy', label: '阴转多云', icon: '⛅', precip: 'none', wetness: 0.06 };
}

export function createRealWorldSync() {
  const listeners = new Set();
  let manualMode = 'auto';
  let liveData = null;
  let refreshTimer = null;

  function buildFallbackLive(now = new Date()) {
    const parts = getSuzhouDateParts(now);
    const baseT = SEASON_TEMP_BASE[parts.month - 1] ?? 16;
    // Slight realistic diurnal curve + subtle day seed
    const diurnal = Math.sin(((parts.minutes - 540) / 1440) * Math.PI * 2) * 3.5;
    const tempC = Math.round(baseT + diurnal);
    // Plum-rain bias in June, otherwise clear/partly cloudy seasonal default
    const isMildCloudy = parts.month === 6 || (parts.day % 5 === 0);
    return {
      condition: isMildCloudy ? 'cloudy' : 'clear',
      label: isMildCloudy ? '多云（离线气候基准）' : '晴朗（离线气候基准）',
      icon: isMildCloudy ? '☁' : '☀',
      precip: 'none',
      wetness: isMildCloudy ? 0.08 : 0.0,
      tempC,
      humidity: isMildCloudy ? 74 : 58,
      windSpeed: 9,
      windDirDeg: 115,
      code: isMildCloudy ? 2 : 0,
      source: 'fallback',
      fetchedAt: now.toISOString(),
    };
  }

  function getState(now = new Date(), overrideMinutes = null) {
    const parts = getSuzhouDateParts(now);
    const solar = computeSolarFor(now, overrideMinutes);
    const season = getSeasonFromDate(parts.date);
    const baseLive = liveData || buildFallbackLive(now);

    if (manualMode !== 'auto' && WEATHER_MODES[manualMode]) {
      const m = WEATHER_MODES[manualMode];
      const tempAdjust =
        manualMode === 'snow' ? Math.min(baseLive.tempC, 1) :
        manualMode === 'heavy_rain' ? baseLive.tempC - 3 :
        baseLive.tempC;
      return {
        mode: manualMode,
        condition: m.id,
        label: m.label,
        icon: m.icon,
        precip: m.precip,
        wetness: m.wetness,
        tempC: tempAdjust,
        humidity: m.precip.includes('rain') ? 90 : m.precip === 'fog' ? 92 : 60,
        windSpeed: m.windSpeed,
        windDirDeg: baseLive.windDirDeg,
        code: baseLive.code,
        source: 'manual',
        season,
        ...solar,
        realDate: parts.date,
        realMinutes: parts.minutes,
        dateStr: parts.dateStr,
        weekday: parts.weekday,
      };
    }

    return {
      mode: 'auto',
      ...baseLive,
      season,
      ...solar,
      realDate: parts.date,
      realMinutes: parts.minutes,
      dateStr: parts.dateStr,
      weekday: parts.weekday,
    };
  }

  function emit() {
    const st = getState();
    for (const fn of listeners) fn(st);
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ctype = res.headers.get('content-type') || '';
      if (!ctype.includes('json')) throw new Error('Non-JSON payload');
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function refreshNow() {
    if (typeof document !== 'undefined' && document.hidden && liveData) {
      return getState();
    }
    const directUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${SUZHOU_COORDS.lat}&longitude=${SUZHOU_COORDS.lon}` +
      '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation&timezone=Asia%2FShanghai';
    const isLocalDev = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const proxyUrl = import.meta.env.VITE_WEATHER_PROXY_URL || (!isLocalDev ? '/api/suzhou-weather' : null);

    try {
      let json = null;
      if (proxyUrl) {
        try {
          json = await fetchJsonWithTimeout(proxyUrl, 1600);
        } catch {
          json = null;
        }
      }
      if (!json) {
        json = await fetchJsonWithTimeout(directUrl, 2800);
      }
      const cur = json?.current;
      if (!cur) throw new Error('Empty weather payload');
      const mapped = mapWmoCodeToCondition(Number(cur.weather_code ?? 0), Number(cur.precipitation ?? 0));
      liveData = {
        ...mapped,
        tempC: Math.round(Number(cur.temperature_2m ?? 16)),
        humidity: Math.round(Number(cur.relative_humidity_2m ?? 64)),
        windSpeed: Math.round(Number(cur.wind_speed_10m ?? 10)),
        windDirDeg: Math.round(Number(cur.wind_direction_10m ?? 110)),
        code: Number(cur.weather_code ?? 0),
        source: 'live',
        fetchedAt: new Date().toISOString(),
      };
    } catch {
      if (!liveData) liveData = buildFallbackLive();
    }
    emit();
    return getState();
  }

  refreshTimer = setInterval(() => { refreshNow(); }, 15 * 60 * 1000);
  // Kick off async live fetch non-blocking
  refreshNow();

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getState,
    setWeatherMode(mode) {
      manualMode = WEATHER_MODES[mode] ? mode : 'auto';
      emit();
      return getState();
    },
    getWeatherMode: () => manualMode,
    refreshNow,
    computeSolarFor,
    dispose() {
      if (refreshTimer) clearInterval(refreshTimer);
    },
  };
}
