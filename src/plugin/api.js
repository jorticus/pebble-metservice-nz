// MetService public web-data client: no API key required.
import { PUBLIC_URL, BASE_URL, USER_AGENT } from './const.js';

export class ApiError extends Error {
  constructor(message, info = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = info.status || 0;
    this.url = info.url || '';
    this.cause = info.cause || null;
  }
}

export function getJson(url, headers) {
  return fetch(url, {
    headers: headers || { 'User-Agent': USER_AGENT, Accept: 'application/json' },
  }).then(function (response) {
    if (!response.ok) {
      throw new ApiError('HTTP ' + response.status + ' for ' + url, { status: response.status, url: url });
    }
    return response.json();
  });
}

function modulesNamed(node, name, pred, out) {
  out = out || [];
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) modulesNamed(node[i], name, pred, out);
    return out;
  }
  if (node.name === name && typeof node.dataUrl === 'string' && (!pred || pred(node))) out.push(node);
  for (const k in node) {
    if (Object.prototype.hasOwnProperty.call(node, k) && node[k] && typeof node[k] === 'object') {
      modulesNamed(node[k], name, pred, out);
    }
  }
  return out;
}

export function absoluteUrl(dataUrl) {
  if (/^https?:\/\//i.test(dataUrl)) return dataUrl;
  return BASE_URL + (dataUrl.charAt(0) === '/' ? '' : '/') + dataUrl;
}

function firstModuleUrl(pages, name, pred) {
  for (let i = 0; i < pages.length; i++) {
    const found = modulesNamed(pages[i], name, pred);
    if (found.length) return absoluteUrl(found[0].dataUrl);
  }
  return null;
}

/** Recursively replace `{ dataUrl }` entries with the fetched JSON (best effort, depth-limited). */
export async function expandDataUrls(data, fetcher, parent, key, depth) {
  parent = parent === undefined ? null : parent;
  key = key === undefined ? null : key;
  depth = depth || 0;
  if (depth > 10 || !data || typeof data !== 'object') return data;
  if (Array.isArray(data)) {
    for (let i = 0; i < data.length; i++) await expandDataUrls(data[i], fetcher, data, i, depth);
    return data;
  }
  if (typeof data.dataUrl === 'string') {
    if (parent === null) return data;
    try {
      parent[key] = await fetcher(absoluteUrl(data.dataUrl), depth + 1);
    } catch (e) {
      console.log('MetService dataUrl expansion failed for ' + data.dataUrl + ': ' + ((e && e.message) || e));
    }
    return parent[key];
  }
  const keys = Object.keys(data);
  for (let i = 0; i < keys.length; i++) {
    await expandDataUrls(data[keys[i]], fetcher, data, keys[i], depth);
  }
  return data;
}

async function expandModule(url, depth) {
  const page = await getJson(url);
  await expandDataUrls(page, expandModule, null, null, (depth || 0) + 1);
  return page;
}

export class MetServiceApi {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || PUBLIC_URL;
    this.userAgent = options.userAgent || USER_AGENT;
  }

  async fetchPublicData(path, options = {}) {
    const url = this.baseUrl + '/' + path;
    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers: { Accept: 'application/json', 'User-Agent': this.userAgent, ...(options.headers || {}) },
      });
    } catch (err) {
      throw new ApiError('Request to ' + url + ' failed: ' + ((err && err.message) || err), { url: url, cause: err });
    }
    if (!response.ok) {
      throw new ApiError('Request failed with status ' + response.status, { status: response.status, url: url });
    }
    return response.json();
  }

  _optional(url) {
    return getJson(url).catch(function (e) {
      console.log('MetService optional module failed (' + url + '): ' + ((e && e.message) || e));
      return null;
    });
  }

  /** Everything the normalizer needs for one MetService location path. */
  async fetchPublicWeather(path, now, options = {}) {
    const locationUrl = this.baseUrl + '/' + path;
    const daysUrl = locationUrl + '/7-days';
    const results = await Promise.all([getJson(locationUrl), getJson(daysUrl)]);
    const locationPage = results[0];
    const daysPage = results[1];

    const currentUrl = firstModuleUrl([locationPage], 'current-conditions/1', function (m) {
      return /\/currentConditions\//.test(m.dataUrl) && !/mini=true/.test(m.dataUrl);
    }) || firstModuleUrl([locationPage], 'current-conditions/1', function (m) {
      return /\/currentConditions\//.test(m.dataUrl);
    });
    const graphUrl = firstModuleUrl([locationPage], 'forty-eight-hour-forecast/1', function (m) {
      return /\/48hourGraph\//.test(m.dataUrl);
    }) || firstModuleUrl([locationPage], 'forty-eight-hour-forecast/1');
    const sevenDayUrl = firstModuleUrl([daysPage, locationPage], 'city-forecast/tabs/1', function (m) {
      return /\/sevenDayForecast\//.test(m.dataUrl);
    }) || firstModuleUrl([daysPage, locationPage], 'city-forecast/tabs/1');
    const twoDayUrl = firstModuleUrl([locationPage, daysPage], 'city-forecast/tabs/1', function (m) {
      return /\/twoDayForecast\//.test(m.dataUrl);
    }) || firstModuleUrl([locationPage, daysPage], 'city-forecast/tabs/1', function (m) {
      return /\/twoDayForecast\//.test(m.dataUrl);
    });
    const integrationsUrl = firstModuleUrl([locationPage], 'integrations', function (m) {
      return /\/integrations\//.test(m.dataUrl);
    });
    // Sun-and-moon is not part of the core provider payload; it is fetched only when a caller
    // also asks for the moon properties.
    const sunMoonUrl = options.sunMoon ? firstModuleUrl([locationPage, daysPage], 'sun-and-moon', function (m) {
      return /\/sunAndMoon\//.test(m.dataUrl);
    }) : null;

    const optional = await Promise.all([
      currentUrl ? this._optional(currentUrl) : Promise.resolve(null),
      graphUrl ? this._optional(graphUrl) : Promise.resolve(null),
      sevenDayUrl ? this._optional(sevenDayUrl) : Promise.resolve(null),
      integrationsUrl ? this._optional(integrationsUrl) : Promise.resolve(null),
      twoDayUrl ? this._optional(twoDayUrl) : Promise.resolve(null),
      sunMoonUrl ? this._optional(sunMoonUrl) : Promise.resolve(null),
    ]);

    const location = locationPage.location || {};
    let warningsUrl = null;
    if (location.type && location.key) {
      warningsUrl = this.baseUrl + '/warnings-service/' + encodeURIComponent(location.type) + '/' + encodeURIComponent(location.key);
    } else if (typeof location.warningDataUrl === 'string') {
      warningsUrl = absoluteUrl(location.warningDataUrl);
    }
    let warnings = [];
    if (warningsUrl) {
      try {
        const warningBody = await getJson(warningsUrl);
        warnings = Array.isArray(warningBody && warningBody.warnings) ? warningBody.warnings : [];
      } catch (e) {
        console.log('MetService warnings failed: ' + ((e && e.message) || e));
      }
    }

    return {
      fetchedAt: now,
      location: location,
      current: optional[0],
      graph: optional[1],
      sevenDay: optional[2],
      integrations: optional[3],
      twoDay: optional[4],
      sunAndMoon: optional[5],
      warnings: warnings,
    };
  }
}

import { readCache, writeCache } from './cache.js';
import { CACHE_TTL_MS } from './const.js';

/**
 * The cached public weather if fresh, else a fresh fetch; a stale cache is the fallback on error.
 * Resolves to `{ entry, stale }`.
 */
export async function publicWeather(path, now, api) {
  const saved = readCache(path);
  if (saved && now < saved.expiresAt) return { entry: saved, stale: false };
  try {
    const data = await (api || getDefaultApi()).fetchPublicWeather(path, now);
    if (!data.current && !data.graph && !data.sevenDay) throw new Error('no MetService data for ' + path);
    return { entry: writeCache(path, data, now), stale: false };
  } catch (e) {
    if (saved && saved.data) {
      console.log('Using stale MetService cache for ' + path + ': ' + ((e && e.message) || e));
      return { entry: saved, stale: true };
    }
    throw e;
  }
}

let defaultApi = null;

export function getDefaultApi() {
  if (!defaultApi) defaultApi = new MetServiceApi();
  return defaultApi;
}
