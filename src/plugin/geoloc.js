// Location resolution: user weather locations (preferences) else phone geolocation,
// matched to the MetService city table, city-only and New Zealand only.
import { LOCATIONS, METSERVICE_LOCATIONS, num, normText, readSource } from './const.js';

export function currentPosition() {
  return new Promise(function (resolve, reject) {
    navigator.geolocation.getCurrentPosition(
      function (position) { resolve(position.coords); },
      function (error) { reject(error); },
      { maximumAge: 60 * 1000, timeout: 20 * 1000 }
    );
  });
}

// Rough check whether location is in New Zealand
export function inNz(lat, lon) {
  return typeof lat === 'number' && typeof lon === 'number' &&
    lat >= -48 && lat <= -33 && lon >= 165 && lon <= 180;
}

export function findMetLocationByLabel(name) {
  const key = normText(name);
  if (!key) return null;
  for (let i = 0; i < METSERVICE_LOCATIONS.length; i++) {
    const entry = METSERVICE_LOCATIONS[i];
    if (normText(entry[0]) === key) return { label: entry[0], path: entry[1], lat: entry[2], lon: entry[3] };
  }
  return null;
}

// Nearest metservice location entry by great-circle approximation.
export function nearestMetLocation(lat, lon) {
  const cosLat = Math.cos(lat * Math.PI / 180);
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < METSERVICE_LOCATIONS.length; i++) {
    const entry = METSERVICE_LOCATIONS[i];
    const dLat = entry[2] - lat;
    const dLon = (entry[3] - lon) * cosLat;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestD) { bestD = d; best = entry; }
  }
  return best
    ? { label: best[0], path: best[1], lat: best[2], lon: best[3], dist_km: Math.sqrt(bestD) * 111.32 }
    : null;
}

/**
 * The user's weather locations as MetService entries: [{ id, name, current, path, lat, lon }].
 * A place at coordinates outside New Zealand yields null (omitted from the response).
 */
export async function places() {
  // Query the user's defined weather locations (default is 'current')
  let locations;
  try {
    locations = (await readSource(LOCATIONS)).instances;
  } catch (e) {
    console.log('No weather locations (' + ((e && e.code) || e) + '); using the current position');
  }
  if (!locations || !locations.length) {
    locations = [{
      instanceId: 'current',
      properties: { name: { shortText: { text: 'Current location' } }, current: { boolean: { value: true } } },
    }];
  }

  const found = await Promise.all(locations.map(async function (location) {
    const p = location.properties || {};
    const id = location.instanceId;
    const name = (p.name && p.name.shortText && p.name.shortText.text) || 'Weather';
    const current = !!(p.current && p.current.boolean && p.current.boolean.value);
    let lat = num(p.latitude && p.latitude.numericValue && p.latitude.numericValue.value);
    let lon = num(p.longitude && p.longitude.numericValue && p.longitude.numericValue.value);

    // If lat/lon not provided, look up current position (requires Location permission)
    if (current || lat === null || lon === null) {
      try {
        const coords = await currentPosition();
        lat = coords.latitude;
        lon = coords.longitude;
      } catch (e) {
        console.log('Geolocation failed for ' + name + ': ' + ((e && e.message) || e));
        return null;
      }
    }

    // MetService only supports NZ, no point in allowing anything else..
    if (!inNz(lat, lon)) return null;

    // Find matching metservice location by name (via hard-coded location table). Kept only if the
    // resolved place is near the coordinates we have (the label is user-editable), otherwise the
    // nearest location is used and the user's label is kept.
    const byName = findMetLocationByLabel(name);
    const near = nearestMetLocation(lat, lon);
    if (byName && Math.abs(byName.lat - lat) < 1.0 && Math.abs(byName.lon - lon) < 1.2) {
      return {
        id: id, name: name, current: current, path: byName.path,
        lat: byName.lat, lon: byName.lon, geoLat: lat, geoLon: lon,
      };
    }
    if (byName && near && near.dist_km <= 100) {
      return {
        id: id, name: name, current: current, path: byName.path,
        lat: byName.lat, lon: byName.lon, geoLat: lat, geoLon: lon,
      };
    }

    // Then find by nearest matching lat/lon (via hard-coded location table)
    if (near && near.dist_km <= 100) {
      return {
        id: id, name: name, current: current, path: near.path,
        lat: near.lat, lon: near.lon, geoLat: lat, geoLon: lon,
      };
    }

    // No good match
    return null;
  }));
  return found.filter(function (place) { return place; });
}
