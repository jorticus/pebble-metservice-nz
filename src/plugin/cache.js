// Local storage cache for fetched MetService payloads.
import { CACHE_PREFIX, CACHE_TTL_MS } from './const.js';

export { CACHE_PREFIX, CACHE_TTL_MS };

export function cacheKey(path) {
  return CACHE_PREFIX + path;
}

export function readCache(path) {
  try {
    var saved = JSON.parse(localStorage.getItem(cacheKey(path)));
    return saved && saved.data ? saved : null;
  } catch (e) {
    return null;
  }
}

export function writeCache(path, data, now) {
  const entry = { fetchedAt: now, expiresAt: now + CACHE_TTL_MS, data: data };
  try {
    localStorage.setItem(cacheKey(path), JSON.stringify(entry));
  } catch (e) {
    console.log('Cache write failed: ' + e);
  }
  return entry;
}

export function invalidateCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(CACHE_PREFIX) === 0) keys.push(k);
    }
    keys.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) {
    console.log('Cache invalidation failed: ' + e);
  }
}
