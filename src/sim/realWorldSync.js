// A scene preset, independent of the device clock and location.
export const OPENING_SCENE = Object.freeze({
  minutes: 14 * 60 + 30,
  season: 'autumn',
  weather: 'clear',
});

export const SCENE_TIMES = Object.freeze({
  morning: 460, autumn: OPENING_SCENE.minutes, sunset: 1020, night: 1110,
});

const weatherEffects = {
  clear: { label: '晴朗微风', icon: '☀', precip: 'none', wetness: 0, windSpeed: 9 },
  cloudy: { label: '多云', icon: '☁', precip: 'none', wetness: 0.08, windSpeed: 11 },
  rain: { label: '江南细雨', icon: '🌧', precip: 'rain', wetness: 0.72, windSpeed: 14 },
  heavy_rain: { label: '大雨', icon: '⛈', precip: 'heavy_rain', wetness: 0.96, windSpeed: 24 },
  fog: { label: '薄雾', icon: '🌫', precip: 'fog', wetness: 0.35, windSpeed: 5 },
  snow: { label: '飘雪', icon: '❄', precip: 'snow', wetness: 0.45, windSpeed: 12 },
};

export function sceneWeather(mode = OPENING_SCENE.weather) {
  if (typeof mode !== 'string' || !Object.hasOwn(weatherEffects, mode)) return null;
  return Object.freeze({
    ...weatherEffects[mode],
    season: OPENING_SCENE.season,
    source: 'scene',
    mode,
    condition: mode,
    windDirDeg: 115,
  });
}
