// Normalisation of MetService public web data into the plugin's declared property shapes.
import {
  HOURS, DAYS, HOUR_MS, DAY_MS, REQUIRED_SCALARS, REQUIRED_DAILY_SERIES, num, normText,
  isoOffsetMinutes, localMidnight, localDate, epochSec,
} from './const.js';

// ---------------------------------------------------------------- units

export function inUnit(celsius, unit) {
  return Math.round(unit === '°F' ? celsius * 9 / 5 + 32 : celsius) + unit;
}

export function windText(kmh, unit) {
  const factor = { 'km/h': 1, mph: 0.621371, knots: 0.539957, 'm/s': 1 / 3.6 }[unit];
  if (!factor) return Math.round(kmh) + ' km/h';
  return Math.round(kmh * factor) + ' ' + unit;
}

export function temperatureEnvelope(celsius, unit) {
  if (celsius === null || celsius === undefined) return null;
  const text = inUnit(celsius, unit);
  return { shortText: { text: text }, longText: { text: text }, numericValue: { value: celsius, unit: '°C' } };
}

export function percentEnvelope(value) {
  if (value === null || value === undefined) return null;
  return {
    numericValue: { value: value, unit: '%', min: 0, max: 100 },
    shortText: { text: Math.round(value) + '%' },
  };
}

// ---------------------------------------------------------------- conditions

export function conditionCode(slug) {
  const s = normText(slug).replace(/_/g, '-');
  if (!s) return 'unknown';
  if (s.indexOf('snow') >= 0) return s.indexOf('heavy') >= 0 ? 'heavy_snow' : 'light_snow';
  if (s.indexOf('sleet') >= 0 || s.indexOf('hail') >= 0) return 'rain_and_snow';
  if (s.indexOf('thunder') >= 0) return 'heavy_rain';
  if (s === 'windy') return 'cloudy';
  if (s.indexOf('wind-rain') >= 0 || (s.indexOf('wind') >= 0 && s.indexOf('rain') >= 0)) return 'heavy_rain';
  if (s.indexOf('drizzle') >= 0 || s.indexOf('few-shower') >= 0 || s.indexOf('isolated') >= 0) return 'light_rain';
  if (s.indexOf('shower') >= 0) return s.indexOf('heavy') >= 0 ? 'heavy_rain' : 'light_rain';
  if (s.indexOf('rain') >= 0) return 'heavy_rain';
  if (s.indexOf('fine') === 0 || s === 'sunny' || s === 'clear') return 'sun';
  if (s.indexOf('partly') >= 0) return 'partly_cloudy';
  if (s.indexOf('cloud') >= 0 || s.indexOf('overcast') >= 0 || s.indexOf('fog') >= 0 ||
    s.indexOf('mist') >= 0 || s.indexOf('frost') >= 0) return 'cloudy';
  return 'unknown';
}

export function conditionText(slug) {
  const s = normText(slug).replace(/_/g, '-');
  if (!s) return 'Unknown';
  if (s.indexOf('snow') >= 0) return s.indexOf('heavy') >= 0 ? 'Heavy snow' : 'Snow';
  if (s.indexOf('sleet') >= 0) return 'Sleet';
  if (s.indexOf('hail') >= 0) return 'Hail';
  if (s.indexOf('thunder') >= 0) return s.indexOf('shower') >= 0 ? 'Thunder showers' : 'Thunder';
  if (s.indexOf('wind-rain') >= 0) return 'Rain';
  if (s === 'windy') return 'Windy';
  if (s.indexOf('drizzle') >= 0) return 'Drizzle';
  if (s.indexOf('few-shower') >= 0) return 'Few showers';
  if (s.indexOf('shower') >= 0) return 'Showers';
  if (s.indexOf('rain') >= 0) return 'Rain';
  if (s.indexOf('fine') === 0 || s === 'sunny') return 'Fine';
  if (s.indexOf('partly') >= 0) return 'Partly cloudy';
  if (s.indexOf('fog') >= 0) return 'Fog';
  if (s.indexOf('cloud') >= 0 || s.indexOf('overcast') >= 0) return 'Cloudy';
  if (s.indexOf('wind') >= 0) return 'Windy';
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');
}

// ---------------------------------------------------------------- glyphs
// 4-bpp palettised with index 0 transparent: `image` is a disc in the condition's colour (1)
// with the shape in white (2); `icon` is the shape alone, in black (1).

export const DISC = {
  sun: 0xF8, partly_cloudy: 0xF8, light_snow: 0xCB, heavy_snow: 0xCB,
  light_rain: 0xC7, heavy_rain: 0xC7, rain_and_snow: 0xC7,
};
export const GREY = 0xEA;
export const WHITE = 0xFF;
export const BLACK = 0xC0;

export function glyph(code, size, mono) {
  size = Math.max(4, Math.min(260, Math.round(size)));
  const canvas = new Uint8Array(size * size);
  const ink = mono ? 1 : 2;
  const scale = mono ? 1.25 : 1;
  function circle(cx, cy, r, colour) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(size - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(size - 1, Math.ceil(cx + r)); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) canvas[y * size + x] = colour;
      }
    }
  }
  function rect(left, top, width, height) {
    for (let y = Math.max(0, Math.floor(top)); y <= Math.min(size - 1, Math.floor(top + height)); y++) {
      for (let x = Math.max(0, Math.floor(left)); x <= Math.min(size - 1, Math.floor(left + width)); x++) {
        canvas[y * size + x] = ink;
      }
    }
  }
  function line(x0, y0, x1, y1, thickness) {
    const steps = Math.floor(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) * 2 + 1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      circle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, thickness / 2, ink);
    }
  }
  function sun(cx, cy, r) {
    r *= scale;
    circle(cx, cy, r, ink);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      line(cx + Math.cos(angle) * r * 1.6, cy + Math.sin(angle) * r * 1.6,
        cx + Math.cos(angle) * r * 2.2, cy + Math.sin(angle) * r * 2.2, Math.max(1.5, size * 0.03));
    }
  }
  function cloud(lift) {
    const base = size * 0.62 - lift;
    const puff = size * 0.17 * scale;
    circle(size * 0.38, base - puff * 0.75, puff, ink);
    circle(size * 0.54, base - puff * 1.15, puff * 0.82, ink);
    circle(size * 0.66, base - puff * 0.55, puff * 0.66, ink);
    const half = puff * 0.42;
    const left = size * 0.30 - (scale - 1) * size * 0.06;
    const right = size * 0.70 + (scale - 1) * size * 0.06;
    circle(left, base - half, half, ink);
    circle(right, base - half, half, ink);
    rect(left, base - half * 2, right - left, half * 2);
  }
  function streaks(count, flakes) {
    cloud(size * -0.06);
    const top = size * 0.72;
    const first = 0.5 - (count - 1) * 0.06;
    for (let i = 0; i < count; i++) {
      const x = size * (first + i * 0.12);
      if (flakes) circle(x, top + size * 0.06, size * 0.04 * scale, ink);
      else line(x, top, x - size * 0.05, top + size * 0.12, Math.max(1.5, size * 0.035 * scale));
    }
  }

  if (!mono) circle(size / 2, size / 2, size / 2, 1);
  switch (code) {
    case 'sun': sun(size / 2, size / 2, size * 0.16); break;
    case 'partly_cloudy': sun(size * 0.62, size * 0.32, size * 0.12); cloud(size * 0.06); break;
    case 'cloudy': cloud(0); break;
    case 'light_rain': streaks(3, false); break;
    case 'heavy_rain': streaks(4, false); break;
    case 'light_snow': streaks(3, true); break;
    case 'heavy_snow': streaks(4, true); break;
    case 'rain_and_snow': streaks(2, false); streaks(1, true); break;
    default:
      if (mono) {
        circle(size / 2, size / 2, size * 0.44, ink);
        circle(size / 2, size / 2, size * 0.36, 0);
      }
  }

  // Two pixels a byte, even x in the high nibble, rows padded to a whole byte.
  const stride = Math.ceil(size / 2);
  let packed = '';
  for (let y = 0; y < size; y++) {
    for (let b = 0; b < stride; b++) {
      const hi = canvas[y * size + b * 2];
      const lo = b * 2 + 1 < size ? canvas[y * size + b * 2 + 1] : 0;
      packed += String.fromCharCode((hi << 4) | lo);
    }
  }
  const palette = mono ? [0x00, BLACK] : [0x00, DISC[code] || GREY, WHITE];
  return {
    pixels: btoa(packed),
    palette: btoa(String.fromCharCode.apply(null, palette)),
    width: size,
    height: size,
  };
}

export function iconSizeOf(iconPixelSize) {
  if (!iconPixelSize) return 0;
  const size = Math.min(iconPixelSize.w || iconPixelSize.width || 0, iconPixelSize.h || iconPixelSize.height || 0);
  return size > 0 ? Math.max(4, Math.min(260, Math.round(size))) : 0;
}

export function conditionShapes(slug, size, withLongText) {
  const code = conditionCode(slug);
  const shapes = { shortText: { text: conditionText(slug) } };
  if (withLongText) shapes.longText = { text: conditionText(slug) };
  if (size) {
    shapes.icon = glyph(code, size, true);
    shapes.image = glyph(code, size, false);
  }
  return shapes;
}

// ---------------------------------------------------------------- payload helpers

export function hourlyByTime(entry) {
  const columns = (entry.graph && entry.graph.graph && entry.graph.graph.columns) || [];
  const byTime = {};
  columns.forEach(function (column) {
    const at = Date.parse(column.date);
    if (!isFinite(at)) return;
    const hourAt = at - (((at % HOUR_MS) + HOUR_MS) % HOUR_MS);
    byTime[hourAt] = {
      temp: num(column.temperature),
      rain: num(column.rainFallPerHour !== undefined ? column.rainFallPerHour : column.rainfall),
      windSpeed: num(column.wind && column.wind.speed),
      windDirection: column.wind && column.wind.direction,
    };
  });
  return { byTime: byTime, columns: columns };
}

export function forecastDays(entry, offsetMin, midnight) {
  let days = (entry.sevenDay && entry.sevenDay.days) || [];
  const midnightDate = localDate(midnight, offsetMin);
  const out = [];
  const firstDate = days.length ? localDate(Date.parse(days[0].date), offsetMin) : null;
  if (firstDate && firstDate > midnightDate) {
    out.push(null);
  } else if (firstDate && firstDate < midnightDate) {
    days = days.filter(function (d) { return localDate(Date.parse(d.date), offsetMin) >= midnightDate; });
  }
  days.forEach(function (d) {
    const f = (d.forecasts && d.forecasts[0]) || {};
    out.push({
      date: d.date,
      condition: d.condition || (d.breakdown && d.breakdown.afternoon && d.breakdown.afternoon.condition) || null,
      high: num(d.highTemp !== undefined ? d.highTemp : f.highTemp),
      low: num(d.lowTemp !== undefined ? d.lowTemp : f.lowTemp),
      sunrise: epochSec(f.sunrise),
      sunset: epochSec(f.sunset),
      statement: f.statement || null,
    });
  });
  return out.slice(0, DAYS);
}

function todaySun(entry, offsetMin, midnight, days) {
  const midnightDate = localDate(midnight, offsetMin);
  const list = (entry.graph && entry.graph.graph && entry.graph.graph.sunriseSunset) || [];
  for (let i = 0; i < list.length; i++) {
    const date = localDate(Date.parse(list[i].date), offsetMin);
    if (date === midnightDate) {
      return { rise: epochSec(list[i].sunRiseISO), set: epochSec(list[i].sunSetISO) };
    }
  }
  if (days[0] && (days[0].sunrise !== null || days[0].sunset !== null)) {
    return { rise: days[0].sunrise, set: days[0].sunset };
  }
  return { rise: null, set: null };
}

export function localOffsetMinutes(data, now) {
  const stamps = [];
  const columns = (data.graph && data.graph.graph && data.graph.graph.columns) || [];
  columns.forEach(function (c) { stamps.push(c.date); });
  ((data.sevenDay && data.sevenDay.days) || []).forEach(function (d) { stamps.push(d.date); });
  ((data.graph && data.graph.graph && data.graph.graph.sunriseSunset) || []).forEach(function (s) { stamps.push(s.date); });
  stamps.push(data.fetchedAt ? new Date(data.fetchedAt).toISOString() : '');
  let best = null;
  let bestDiff = Infinity;
  stamps.forEach(function (iso) {
    const m = isoOffsetMinutes(iso);
    const t = Date.parse(iso);
    if (m === null || !isFinite(t)) return;
    const diff = Math.abs(t - now);
    if (diff < bestDiff) { bestDiff = diff; best = m; }
  });
  return best === null ? 720 : best;
}

export function uvFromLabel(label) {
  const key = normText(label).replace(/[^a-z ]/g, '').trim();
  if (!key) return null;
  if (key === 'low' || key === 'none') return 2;
  if (key === 'moderate' || key === 'medium') return 5;
  if (key === 'high') return 7;
  if (key === 'very high') return 9;
  if (key === 'extreme') return 11;
  return null;
}

export function uvFromStatus(status) {
  const key = normText(status).replace(/^status[- ]?/, '').replace(/[^a-z]/g, '');
  if (!key) return null;
  if (key === 'good' || key === 'low' || key === 'none') return { value: 2, label: 'Low' };
  if (key === 'medium' || key === 'moderate') return { value: 5, label: 'Moderate' };
  if (key === 'high') return { value: 7, label: 'High' };
  if (key === 'veryhigh') return { value: 9, label: 'Very high' };
  if (key === 'extreme') return { value: 11, label: 'Extreme' };
  return null;
}

export function findSunProtection(root) {
  const stack = [root];
  let seen = 0;
  while (stack.length && seen < 500) {
    const node = stack.pop();
    seen += 1;
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) stack.push(node[i]);
      continue;
    }
    const sp = node.sunProtection;
    if (sp && typeof sp === 'object' && !Array.isArray(sp)) {
      if (sp.uvAlertLevel !== undefined && sp.uvAlertLevel !== null && sp.uvAlertLevel !== '') return sp;
    }
    for (const k in node) {
      if (Object.prototype.hasOwnProperty.call(node, k) && node[k] && typeof node[k] === 'object') {
        stack.push(node[k]);
      }
    }
  }
  return null;
}

export function findUv(entry, today) {
  const candidates = [];
  const day = (entry.sevenDay && entry.sevenDay.days && entry.sevenDay.days[0]) || null;
  if (day) {
    candidates.push(day.uv, day.uvIndex, day.forecasts && day.forecasts[0] && day.forecasts[0].uvIndex,
      day.forecasts && day.forecasts[0] && day.forecasts[0].uv);
  }
  const current = entry.current && entry.current.observations;
  if (current) {
    candidates.push(current.uv, current.uvIndex,
      current.ultraviolet && current.ultraviolet[0] && current.ultraviolet[0].index);
  }
  for (let i = 0; i < candidates.length; i++) {
    const uv = num(candidates[i]);
    if (uv !== null) return { value: uv, label: null };
  }
  const sp = findSunProtection(entry.integrations || entry);
  if (sp) {
    const numeric = num(sp.uvAlertLevel);
    if (numeric !== null) return { value: numeric, label: null };
    const fromLabel = uvFromLabel(sp.uvAlertLevel);
    if (fromLabel !== null) return { value: fromLabel, label: String(sp.uvAlertLevel).trim() };
    const fromStatus = uvFromStatus(sp.status);
    if (fromStatus) {
      fromStatus.nextDay = /tomorrow/i.test(String(sp.uvAlertLevel || ''));
      return fromStatus;
    }
  }
  return null;
}

export function currentConditionForPeriod(entry, now, offsetMin) {
  const days = (entry.twoDay && entry.twoDay.days) || [];
  const date = localDate(localMidnight(now, offsetMin), offsetMin);
  let day = null;
  for (let i = 0; i < days.length; i++) {
    const d = Date.parse(days[i].date);
    if (isFinite(d) && localDate(localMidnight(d, offsetMin), offsetMin) === date) { day = days[i]; break; }
  }
  const breakdown = day && day.breakdown;
  if (!breakdown) return null;
  const hour = Math.floor((((now + offsetMin * 60000) % DAY_MS) + DAY_MS) % DAY_MS / HOUR_MS);
  let period;
  if (hour >= 6 && hour < 12) period = 'morning';
  else if (hour >= 12 && hour < 18) period = 'afternoon';
  else if (hour >= 18) period = 'evening';
  else period = 'overnight';
  const part = breakdown[period];
  return part && part.condition ? part.condition : null;
}

export function windDegrees(direction) {
  const d = normText(direction).toUpperCase();
  if (!d || d === 'CALM' || d === 'VRB' || d === 'VARIABLE') return 0;
  const compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = compass.indexOf(d);
  if (index < 0) return null;
  return index * 22.5;
}

export function numArray(values, unit, min, max, shortFn) {
  const numeric = { values: values, unit: unit };
  if (typeof min === 'number') numeric.min = min;
  if (typeof max === 'number') numeric.max = max;
  const shape = { numericValue: numeric };
  if (shortFn) {
    shape.shortText = { values: values.map(function (v) { return v === null || v === undefined ? null : shortFn(v); }) };
  }
  return shape;
}

export function series(midnight, stepMs, shapes) {
  shapes.start = Math.round(midnight / 1000);
  shapes.stepSec = stepMs / 1000;
  return { series: shapes };
}

// ---------------------------------------------------------------- normalization

function firstValue(list) {
  return Array.isArray(list) && list.length ? list[0] : null;
}

function textEnvelope(text) {
  if (!text) return null;
  return { shortText: { text: text }, longText: { text: text } };
}

function uvIndexRisk(value) {
  if (value === null || value === undefined) return null;
  if (value <= 2) return 'Low';
  if (value <= 5) return 'Moderate';
  if (value <= 7) return 'High';
  if (value <= 10) return 'Very high';
  return 'Extreme';
}

function dayForDate(entry, now, offsetMin) {
  const days = (entry.twoDay && entry.twoDay.days) || [];
  const date = localDate(localMidnight(now, offsetMin), offsetMin);
  for (let i = 0; i < days.length; i++) {
    const d = Date.parse(days[i].date);
    if (isFinite(d) && localDate(localMidnight(d, offsetMin), offsetMin) === date) return days[i];
  }
  return days[0] || null;
}

function todayBreakdown(data, now, offset) {
  const day = dayForDate(data, now, offset);
  return day && day.breakdown ? day.breakdown : null;
}

function todayFireWeather(data, now, offset) {
  const day = dayForDate(data, now, offset);
  const fw = day && day.fireWeatherData && day.fireWeatherData.fireWeather;
  if (!fw) return null;
  const season = fw.season && (fw.season.short || fw.season.status);
  const danger = fw.danger && (fw.danger.forecast || fw.danger.dailyObservation);
  if (!season && !danger) return null;
  return { season: season, danger: danger };
}

function extractDrying(data) {
  const ints = data.integrations || {};
  const states = ints.dryingIndex && ints.dryingIndex.dryingState;
  if (Array.isArray(states)) {
    let morning = null;
    let afternoon = null;
    let nextGoodDay = null;
    for (let i = 0; i < states.length; i++) {
      const entry = states[i];
      const text = entry && typeof entry === 'object' ? String(entry.text || '') : String(entry || '');
      if (text.indexOf('Morning:') === 0) morning = text.slice('Morning:'.length).trim();
      else if (text.indexOf('Afternoon:') === 0) afternoon = text.slice('Afternoon:'.length).trim();
      else if (text.toLowerCase().indexOf('next good day') === 0) {
        nextGoodDay = text.indexOf(':') !== -1 ? text.split(':').slice(1).join(':').trim() : text;
      } else if (text) morning = text;
    }
    if (afternoon === null && morning !== null) afternoon = morning;
    if (morning !== null || afternoon !== null) {
      const parts = [];
      if (morning !== null) parts.push('Morning: ' + morning);
      if (afternoon !== null) parts.push('Afternoon: ' + afternoon);
      if (nextGoodDay) parts.push('Next good day: ' + nextGoodDay);
      return { morning: morning || afternoon, summary: parts.join(' · ') };
    }
  }
  if (data.drying_morning || data.drying_afternoon) {
    const morning = data.drying_morning || data.drying_afternoon;
    const parts = [];
    if (data.drying_morning) parts.push('Morning: ' + data.drying_morning);
    if (data.drying_afternoon) parts.push('Afternoon: ' + data.drying_afternoon);
    if (data.drying_next_good_day) parts.push('Next good day: ' + data.drying_next_good_day);
    return { morning: morning, summary: parts.join(' · ') };
  }
  return null;
}

function extractPollen(data) {
  const ints = data.integrations || {};
  const levels = ints.pollenLevels || ints.pollen;
  if (!levels) return null;
  const level = typeof levels === 'object'
    ? (levels.level || (levels.pollenLevels && levels.pollenLevels.level))
    : String(levels);
  const type = typeof levels === 'object' && levels.type ? String(levels.type) : '';
  if (!level) return null;
  return type ? level + ' (' + type + ')' : level;
}

function extractMoon(node) {
  if (!node || typeof node !== 'object') return null;
  // The sun-and-moon module shape is not part of the fixtures; accept common field names.
  const rise = node.rise || node.moonrise || node.moonRise || node.moonRiseISO;
  const set = node.set || node.moonset || node.moonSet || node.moonSetISO;
  const phase = node.phase || node.moonPhase || node.phaseName;
  if (!rise && !set && !phase) return null;
  return {
    rise: rise ? String(rise) : null,
    set: set ? String(set) : null,
    phase: phase ? String(phase) : null,
    riseSec: epochSec(rise),
    setSec: epochSec(set),
  };
}

/**
 * Convert a fetched MetService payload (`{ current, graph, sevenDay, twoDay, integrations,
 * sunAndMoon, warnings, ... }`) into the plugin instance properties for one place.
 * Returns `{ properties, uv }`, or null if there is no usable temperature at all.
 */
export function normalizeWeather(place, entry, request, userUnits, now) {
  request = request || {};
  userUnits = userUnits || { temperature: '°C', wind: 'km/h' };
  const data = entry.data || entry;
  const offset = localOffsetMinutes(data, now);
  const midnight = localMidnight(now, offset);
  const hours = hourlyByTime(data);
  let days = forecastDays(data, offset, midnight);
  const size = iconSizeOf(request.iconPixelSize);

  const requested = request.properties;
  // Optional properties honour request.properties; the provider-required ones are always built.
  function wanted(name) {
    if (!requested || requested.indexOf(name) >= 0) return true;
    return REQUIRED_SCALARS.indexOf(name) >= 0 || REQUIRED_DAILY_SERIES.indexOf(name) >= 0;
  }

  const observable = data.current && data.current.observations;
  const temperatureObs = observable && firstValue(observable.temperature);
  const rainObs = observable && firstValue(observable.rain);
  const windObs = observable && firstValue(observable.wind);
  const pressureObs = observable && firstValue(observable.pressure);

  const currentTemp = temperatureObs ? num(temperatureObs.current) : null;
  const feelsLike = temperatureObs ? num(temperatureObs.feelsLike) : null;

  // The hour nearest now supplies temperature when the current-conditions module is missing.
  let nowHour = null;
  let nearestDiff = Infinity;
  Object.keys(hours.byTime).forEach(function (key) {
    const diff = Math.abs(Number(key) - now);
    if (diff <= HOUR_MS && diff < nearestDiff) { nearestDiff = diff; nowHour = hours.byTime[key]; }
  });
  const observedTemp = currentTemp !== null ? currentTemp : (nowHour ? nowHour.temp : null);
  if (observedTemp === null) return null;

  let today = days[0] || null;
  if (!today) {
    // No seven-day forecast: synthesise the forecast days from observations and the graph so the
    // provider fields still exist.
    const graphSun = todaySun(data, offset, midnight, []);
    const padCount = Math.max(1, DAYS - days.length);
    const synthetic = {
      date: new Date(now).toISOString(),
      condition: null,
      high: temperatureObs && num(temperatureObs.high) !== null ? num(temperatureObs.high) : observedTemp,
      low: temperatureObs && num(temperatureObs.low) !== null ? num(temperatureObs.low) : observedTemp,
      sunrise: graphSun.rise,
      sunset: graphSun.set,
      statement: null,
    };
    for (let i = 0; i < padCount; i++) {
      days.push({
        date: new Date(midnight + i * DAY_MS).toISOString(),
        condition: synthetic.condition,
        high: synthetic.high,
        low: synthetic.low,
        sunrise: null,
        sunset: null,
        statement: null,
      });
    }
    if (days[0].sunrise === null && days[0].sunset === null) {
      days[0].sunrise = synthetic.sunrise;
      days[0].sunset = synthetic.sunset;
    }
    today = days[0];
  }
  const high = today.high !== null ? today.high
    : (temperatureObs && num(temperatureObs.high) !== null ? num(temperatureObs.high) : observedTemp);
  const low = today.low !== null ? today.low
    : (temperatureObs && num(temperatureObs.low) !== null ? num(temperatureObs.low) : observedTemp);
  const tomorrow = days[1] || null;

  let currentCondition = currentConditionForPeriod(data, now, offset) || (today && today.condition) || null;
  if (!currentCondition && data.graph && data.graph.condition) currentCondition = data.graph.condition;

  const properties = {};
  if (wanted('name')) properties.name = { shortText: { text: place.name } };
  properties.utc_offset = { numericValue: { value: offset, unit: 'min' } };

  // Required provider scalars are always emitted.
  properties.temperature = temperatureEnvelope(observedTemp, userUnits.temperature);
  if (wanted('feels_like')) {
    properties.feels_like = temperatureEnvelope(feelsLike !== null ? feelsLike : observedTemp, userUnits.temperature);
  }
  properties.condition = conditionShapes(currentCondition, size, true);
  properties.condition_code = { longText: { text: conditionCode(currentCondition) } };
  properties.high = temperatureEnvelope(high, userUnits.temperature);
  properties.low = temperatureEnvelope(low, userUnits.temperature);

  const sun = todaySun(data, offset, midnight, days);
  if (sun.rise !== null) properties.sunrise = { timestamp: { value: sun.rise } };
  if (sun.set !== null) properties.sunset = { timestamp: { value: sun.set } };

  const uv = findUv(data, today);
  if (uv !== null && wanted('uv_index')) {
    properties.uv_index = {
      numericValue: { value: uv.value, unit: '', min: 0, max: 12 },
      shortText: { text: String(Math.round(uv.value)) },
      longText: { text: uv.label ? uv.label + ' (UV ' + Math.round(uv.value) + ')' : 'UV ' + Math.round(uv.value) },
    };
  }

  if (rainObs && wanted('humidity')) {
    const humidity = num(rainObs.relativeHumidity);
    if (humidity !== null) properties.humidity = percentEnvelope(humidity);
  }
  if (rainObs && wanted('rainfall')) {
    const rainfall = num(rainObs.rainfall);
    if (rainfall !== null) {
      properties.rainfall = {
        shortText: { text: rainfall + ' mm' },
        longText: { text: rainfall + ' mm' },
        numericValue: { value: rainfall, unit: 'mm' },
      };
    }
  }
  const windSpeed = windObs ? num(windObs.averageSpeed) : (nowHour ? nowHour.windSpeed : null);
  const windDir = windObs && windObs.direction ? windObs.direction : (nowHour ? nowHour.windDirection : null);
  if (windSpeed !== null && wanted('wind_speed')) {
    properties.wind_speed = {
      numericValue: { value: windSpeed, unit: 'km/h' },
      shortText: { text: windText(windSpeed, userUnits.wind) },
    };
  }
  const windDeg = windDir ? windDegrees(windDir) : null;
  if (windDeg !== null && wanted('wind_direction')) {
    properties.wind_direction = { numericValue: { value: windDeg, unit: '°', min: 0, max: 360 } };
  }
  if (windObs && wanted('wind_gust')) {
    const gust = num(windObs.gustSpeed);
    if (gust !== null) {
      properties.wind_gust = {
        shortText: { text: windText(gust, userUnits.wind) },
        longText: { text: windText(gust, userUnits.wind) },
        numericValue: { value: gust, unit: 'km/h' },
      };
    }
  }
  if (windObs && windObs.strength && wanted('wind_strength')) {
    const strength = textEnvelope(String(windObs.strength).trim());
    if (strength) properties.wind_strength = strength;
  }
  if (pressureObs && wanted('pressure')) {
    const pressure = num(pressureObs.atSeaLevel);
    if (pressure !== null) {
      properties.pressure = {
        shortText: { text: pressure + ' hPa' },
        longText: { text: pressure + ' hPa' },
        numericValue: { value: pressure, unit: 'hPa' },
      };
    }
    if (pressureObs.trend && wanted('pressure_trend')) {
      const trend = textEnvelope(String(pressureObs.trend).trim());
      if (trend) properties.pressure_trend = trend;
    }
  }

  // Rain over the next 24 hours from the 48-hour graph.
  const nextRain = [];
  for (let h = 0; h < 24; h++) {
    const at = midnight + h * HOUR_MS;
    if (at < now - HOUR_MS) continue;
    const hour = hours.byTime[at];
    if (hour && hour.rain !== null && hour.rain !== undefined) nextRain.push({ at: at, mm: hour.rain });
  }
  if (nextRain.length && wanted('rain_next_24_hours')) {
    const total = nextRain.reduce(function (sum, r) { return sum + r.mm; }, 0);
    properties.rain_next_24_hours = {
      shortText: { text: total.toFixed(1) + ' mm' },
      longText: { text: total.toFixed(1) + ' mm' },
      numericValue: { value: Math.round(total * 10) / 10, unit: 'mm' },
    };
  }
  if (wanted('next_rain_at')) {
    const wet = nextRain.find(function (r) { return r.mm > 0; });
    if (wet) properties.next_rain_at = { timestamp: { value: Math.round(wet.at / 1000) } };
  }

  const sp = findSunProtection(data.integrations || data);
  const uvMessage = sp && Array.isArray(sp.uvMessage)
    ? sp.uvMessage.map(String).join(' ')
    : (sp && typeof sp.uvMessage === 'string' ? sp.uvMessage : null);
  if (wanted('uv_risk') && uv !== null) {
    const risk = uvIndexRisk(uv.value);
    if (risk) properties.uv_risk = { shortText: { text: risk }, longText: { text: risk } };
  }
  if (wanted('uv_message') && uvMessage) properties.uv_message = { longText: { text: uvMessage } };

  if (today && today.statement && wanted('forecast_text')) {
    properties.forecast_text = { longText: { text: today.statement } };
  }
  if (today && today.statement && wanted('daily_description')) {
    properties.daily_description = series(midnight, DAY_MS, {
      longText: { values: days.map(function (d) { return d && d.statement ? d.statement : null; }) },
    });
  }
  if (today && today.statement && wanted('daily_conditions')) {
    properties.daily_conditions = {
      longText: {
        text: days.filter(function (d) { return d && d.condition; }).map(function (d) {
          return conditionText(d.condition) + ': ' + (d.statement || '');
        }).join('\n'),
      },
    };
  }
  if (wanted('issued_at')) {
    const issued = data.sevenDay && data.sevenDay.days && data.sevenDay.days[0] && data.sevenDay.days[0].issuedAt;
    const sec = epochSec(issued);
    if (sec !== null) properties.issued_at = { timestamp: { value: sec } };
  }
  if (tomorrow) {
    if (tomorrow.condition && wanted('tomorrow_condition')) {
      const cond = textEnvelope(conditionText(tomorrow.condition));
      if (cond) properties.tomorrow_condition = cond;
    }
    if (tomorrow.statement && wanted('tomorrow_description')) {
      properties.tomorrow_description = { longText: { text: tomorrow.statement } };
    }
    if (tomorrow.high !== null && tomorrow.high !== undefined && wanted('tomorrow_high')) {
      const env = temperatureEnvelope(tomorrow.high, userUnits.temperature);
      if (env) properties.tomorrow_high = env;
    }
    if (tomorrow.low !== null && tomorrow.low !== undefined && wanted('tomorrow_low')) {
      const env = temperatureEnvelope(tomorrow.low, userUnits.temperature);
      if (env) properties.tomorrow_low = env;
    }
  }

  // Today's period breakdown from the 2-day module.
  if (wanted('breakdown_morning') || wanted('breakdown_afternoon') ||
      wanted('breakdown_evening') || wanted('breakdown_overnight')) {
    const breakdown = todayBreakdown(data, now, offset);
    if (breakdown) {
      ['morning', 'afternoon', 'evening', 'overnight'].forEach(function (period) {
        const name = 'breakdown_' + period;
        if (!wanted(name)) return;
        const part = breakdown[period];
        if (part && part.condition) {
          const env = textEnvelope(conditionText(part.condition));
          if (env) properties[name] = env;
        }
      });
    }
  }

  // Fire weather from the 2-day module's fireWeatherData.
  const fire = todayFireWeather(data, now, offset);
  if (fire) {
    if (fire.season && wanted('fire_season')) {
      const env = textEnvelope(String(fire.season).trim());
      if (env) properties.fire_season = env;
    }
    if (fire.danger && wanted('fire_danger')) {
      const env = textEnvelope(String(fire.danger).trim());
      if (env) properties.fire_danger = env;
    }
  }

  // Drying index and pollen (integrations module, when present).
  const drying = extractDrying(data);
  if (drying && wanted('drying')) {
    properties.drying = { shortText: { text: drying.morning }, longText: { text: drying.summary } };
  }
  const pollen = extractPollen(data);
  if (pollen && wanted('pollen')) {
    const env = textEnvelope(pollen);
    if (env) properties.pollen = env;
  }

  // Moon from the sun-and-moon module, when present.
  const moon = extractMoon(data.sunAndMoon || data.moon);
  if (moon) {
    if (moon.rise && wanted('moonrise')) {
      properties.moonrise = moon.riseSec !== null
        ? { timestamp: { value: moon.riseSec }, longText: { text: moon.rise } }
        : { longText: { text: moon.rise } };
    }
    if (moon.set && wanted('moonset')) {
      properties.moonset = moon.setSec !== null
        ? { timestamp: { value: moon.setSec }, longText: { text: moon.set } }
        : { longText: { text: moon.set } };
    }
    if (moon.phase && wanted('moon_phase')) {
      const env = textEnvelope(moon.phase);
      if (env) properties.moon_phase = env;
    }
  }

  // Warnings.
  if (Array.isArray(data.warnings) && data.warnings.length) {
    if (wanted('warnings')) {
      properties.warnings = {
        longText: {
          text: data.warnings.map(function (w) {
            const label = w.name || w.title || 'Warning';
            const period = w.threatPeriod ? ' (' + w.threatPeriod + ')' : '';
            return label + period + ': ' + String(w.text || w.statement || '').trim();
          }).join('\n'),
        },
      };
    }
    if (wanted('warnings_summary')) {
      properties.warnings_summary = {
        longText: {
          text: data.warnings.length +
            (data.warnings.length === 1 ? ' warning' : ' warnings') + ': ' +
            data.warnings.map(function (w) { return w.name || w.title || 'Warning'; }).join(', '),
        },
      };
    }
  }

  // ---- hourly series: 48 hours from local midnight; hours without data stay null.
  const wantHourly = wanted('hourly_temperature') || wanted('hourly_condition') ||
    wanted('hourly_condition_code') || wanted('hourly_precipitation_amount');
  if (wantHourly) {
    const hourlyTemps = [];
    const hourlyConditions = [];
    const hourlyAmounts = [];
    const drawn = {};
    function glyphFor(slug, mono) {
      if (!slug) return null;
      const code = conditionCode(slug);
      const key = code + (mono ? ':mono' : ':colour');
      return drawn[key] || (drawn[key] = glyph(code, size, mono));
    }
    for (let h = 0; h < HOURS; h++) {
      const at = midnight + h * HOUR_MS;
      const hour = hours.byTime[at] || null;
      hourlyTemps.push(hour && hour.temp !== null && hour.temp !== undefined ? hour.temp : null);
      const dayIndex = Math.floor(h / 24);
      const dayCondition = days[dayIndex] ? days[dayIndex].condition : null;
      hourlyConditions.push(dayCondition);
      hourlyAmounts.push(hour && hour.rain !== null && hour.rain !== undefined ? hour.rain : null);
    }
    const hourlyProperties = {};
    hourlyProperties.hourly_temperature = series(midnight, HOUR_MS,
      numArray(hourlyTemps, '°C', null, null, function (c) { return inUnit(c, userUnits.temperature); }));
    const hourlyCondition = {
      shortText: { values: hourlyConditions.map(function (slug) { return slug ? conditionText(slug) : null; }) },
      longText: { values: hourlyConditions.map(function (slug) { return slug ? conditionText(slug) : null; }) },
    };
    if (size) {
      hourlyCondition.icon = { values: hourlyConditions.map(function (slug) { return glyphFor(slug, true); }) };
      hourlyCondition.image = { values: hourlyConditions.map(function (slug) { return glyphFor(slug, false); }) };
    }
    hourlyProperties.hourly_condition = series(midnight, HOUR_MS, hourlyCondition);
    hourlyProperties.hourly_condition_code = series(midnight, HOUR_MS, {
      longText: { values: hourlyConditions.map(function (slug) { return slug ? conditionCode(slug) : null; }) },
    });
    hourlyProperties.hourly_precipitation_amount = series(midnight, HOUR_MS,
      numArray(hourlyAmounts, 'mm', 0, null, function (mm) { return mm + ' mm'; }));
    Object.keys(hourlyProperties).forEach(function (name) {
      if (wanted(name)) properties[name] = hourlyProperties[name];
    });
  }

  // ---- daily series: seven-day forecast aligned to today's local date.
  const dailyProperties = {};
  const daySlots = days.length ? days : [null];
  const dayHighs = daySlots.map(function (d) { return d ? d.high : null; });
  const dayLows = daySlots.map(function (d) { return d ? d.low : null; });
  const dayConditions = daySlots.map(function (d) { return d ? d.condition : null; });
  dailyProperties.daily_high = series(midnight, DAY_MS,
    numArray(dayHighs, '°C', null, null, function (c) { return inUnit(c, userUnits.temperature); }));
  dailyProperties.daily_low = series(midnight, DAY_MS,
    numArray(dayLows, '°C', null, null, function (c) { return inUnit(c, userUnits.temperature); }));
  dailyProperties.daily_condition_code = series(midnight, DAY_MS, {
    longText: { values: dayConditions.map(function (slug) { return slug ? conditionCode(slug) : null; }) },
  });
  const dailyCondition = {
    shortText: { values: dayConditions.map(function (slug) { return slug ? conditionText(slug) : null; }) },
    longText: { values: dayConditions.map(function (slug) { return slug ? conditionText(slug) : null; }) },
  };
  if (size) {
    const drawnDaily = {};
    function dailyGlyph(slug, mono) {
      if (!slug) return null;
      const code = conditionCode(slug);
      const key = code + (mono ? ':mono' : ':colour');
      return drawnDaily[key] || (drawnDaily[key] = glyph(code, size, mono));
    }
    dailyCondition.icon = { values: dayConditions.map(function (slug) { return dailyGlyph(slug, true); }) };
    dailyCondition.image = { values: dayConditions.map(function (slug) { return dailyGlyph(slug, false); }) };
  }
  dailyProperties.daily_condition = series(midnight, DAY_MS, dailyCondition);
  dailyProperties.daily_sunrise = series(midnight, DAY_MS, {
    timestamp: { values: daySlots.map(function (d) { return (d && d.sunrise) || null; }) },
  });
  dailyProperties.daily_sunset = series(midnight, DAY_MS, {
    timestamp: { values: daySlots.map(function (d) { return (d && d.sunset) || null; }) },
  });
  Object.keys(dailyProperties).forEach(function (name) {
    if (wanted(name)) properties[name] = dailyProperties[name];
  });

  return { properties: properties, uv: uv };
}
