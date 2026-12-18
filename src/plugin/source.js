// Source handler: fetch per-place weather, build instances, dispatch alerts.
import { LOCATIONS, UNITS, readSource, followingSource, CACHE_TTL_MS, STALE_GRACE_MS } from './const.js';
import { places } from './geoloc.js';
import { getDefaultApi, publicWeather } from './api.js';
import { normalizeWeather } from './weather.js';
import { dispatchAlerts } from './alerts.js';

/** `preferences/units`, or metric if the app can't say. */
export async function units() {
  try {
    const p = (await readSource(UNITS)).instances[0].properties;
    return { temperature: p.temperature.shortText.text, wind: p.wind_speed.shortText.text };
  } catch (e) {
    return { temperature: '°C', wind: 'km/h' };
  }
}

/** Build the plugin instance for one place, or null if there is not enough data. */
export function buildInstance(place, fetched, request, userUnits, now) {
  const entry = fetched && fetched.entry ? fetched.entry : fetched;
  const normalized = normalizeWeather(place, entry, request, userUnits, now);
  if (!normalized) return null;
  const data = entry.data || entry;
  // Alerts never block or fail the response.
  try {
    Promise.resolve(dispatchAlerts(place, data, normalized.uv, now)).catch(function (e) {
      console.log('Alert dispatch failed: ' + ((e && e.message) || e));
    });
  } catch (e) {
    console.log('Alert dispatch failed: ' + ((e && e.message) || e));
  }
  return { instanceId: place.id, properties: normalized.properties };
}

export async function handleSourceRequest(request, respond, now) {
  request = request || {};
  // So this runs again when the user changes their locations or units.
  followingSource(LOCATIONS);
  followingSource(UNITS);

  now = now || Date.now();
  let where;
  try {
    where = await places();
  } catch (e) {
    console.error('No location: ' + ((e && e.message) || e));
    respond.error('PERMISSION_DENIED', (e && e.message) || 'no location');
    return;
  }
  if (!where.length) {
    // Locations exist but geolocation failed or everything is outside New Zealand: if any
    // location needed the phone's position, that's a permission problem; otherwise unavailable.
    let needsPosition = false;
    try {
      const rawLocations = (await readSource(LOCATIONS)).instances || [];
      needsPosition = !rawLocations.length || rawLocations.some(function (location) {
        const p = location.properties || {};
        return (p.current && p.current.boolean && p.current.boolean.value) ||
          !p.latitude || !p.longitude || !p.latitude.numericValue || !p.longitude.numericValue;
      });
    } catch (e) {
      needsPosition = true;
    }
    if (needsPosition) respond.error('PERMISSION_DENIED', 'Location permission is needed to find the weather near you.');
    else respond.error('PLUGIN_UNAVAILABLE', 'MetService only covers New Zealand.');
    return;
  }

  const userUnits = await units();
  let validUntil = Infinity;
  const api = getDefaultApi();

  // A place MetService can't be reached for is left out, rather than failing the others.
  const instances = (await Promise.all(where.map(async function (place) {
    try {
      const fetched = await publicWeather(place.path, now, api);
      const expires = fetched.stale ? now + STALE_GRACE_MS : (fetched.entry.expiresAt || now + CACHE_TTL_MS);
      validUntil = Math.min(validUntil, expires);
      return buildInstance(place, fetched, request, userUnits, now);
    } catch (e) {
      console.error('Fetching MetService weather for ' + place.name + ' failed: ' + ((e && e.message) || e));
      return null;
    }
  }))).filter(function (instance) { return instance; });

  if (!instances.length) {
    respond.error('PLUGIN_UNAVAILABLE', 'Could not reach MetService.');
    return;
  }
  if (!isFinite(validUntil)) validUntil = now + CACHE_TTL_MS;
  respond.data({ validUntilMs: validUntil, instances: instances });
}
