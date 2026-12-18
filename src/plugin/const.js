// Shared constants and small pure helpers for the MetService plugin.

export const LOCATIONS = { category: 'preferences', item: 'weather_location' };
export const UNITS = { category: 'preferences', item: 'units' };

export const USER_AGENT = 'PebbleWeatherPlugin/1.0 github.com/jorticus/pebble-metservice-nz';
export const BASE_URL = 'https://www.metservice.com';
export const PUBLIC_URL = `${BASE_URL}/publicData/webdata`;
export const WARNINGS_SERVICE = 'warnings-service';

export const CACHE_PREFIX = 'metservice.cache.v3:';
export const CACHE_TTL_MS = 20 * 60 * 1000;
export const STALE_GRACE_MS = 5 * 60 * 1000;

export const HOURS = 48;
export const DAYS = 7;
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const UV_ALERT_SETTING = 'metservice.alerts.uv';
export const WARNED_KEY = 'metservice.warned.v1';
export const ALERT_PIN_DURATION_MIN = 24 * 60;

export const REQUIRED_SCALARS = [
  'temperature', 'condition_code', 'utc_offset', 'high', 'low', 'sunrise', 'sunset',
];
export const REQUIRED_DAILY_SERIES = [
  'daily_high', 'daily_low', 'daily_condition_code', 'daily_sunrise', 'daily_sunset',
];

export function num(value) {
  if (typeof value === 'number') return isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return isFinite(n) ? n : null;
  }
  return null;
}

export function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function tinyHash(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

export function isoOffsetMinutes(iso) {
  const m = /([+-])(\d{2}):?(\d{2})\s*$/.exec(String(iso || ''));
  if (!m) return null;
  const minutes = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -minutes : minutes;
}

/** The start of the local day [ms] falls in. */
export function localMidnight(ms, offsetMin) {
  const local = ms + offsetMin * 60000;
  return local - (((local % DAY_MS) + DAY_MS) % DAY_MS) - offsetMin * 60000;
}

/** `YYYY-MM-DD` of the local day starting at [midnight]. */
export function localDate(midnight, offsetMin) {
  return new Date(midnight + offsetMin * 60000).toISOString().slice(0, 10);
}

export function epochSec(iso) {
  const ms = Date.parse(iso);
  return isFinite(ms) ? Math.round(ms / 1000) : null;
}

// The phone app's plugin API is `Pebble.getSource(...)`; some hosts name it `Pebble.readSource(...)`.
export function readSource(ref) {
  const fn = Pebble.readSource || Pebble.getSource;
  if (typeof fn !== 'function') return Promise.reject(new Error('no source reader available'));
  return Promise.resolve(fn.call(Pebble, ref));
}

export function followingSource(ref) {
  const fn = Pebble.subscribeSource || Pebble.followSource;
  if (typeof fn !== 'function') return;
  try { fn.call(Pebble, ref); } catch (e) { console.log('source subscription failed: ' + e); }
}

export function refreshWeatherSources() {
  if (typeof Pebble !== 'undefined' && Pebble && typeof Pebble.refreshSources === 'function') {
    try {
      Pebble.refreshSources(['weather/location']);
    } catch (e) { console.log('refreshSources failed: ' + e); }
  }
}

// MetService public location table: [label, path, latitude, longitude].
export const METSERVICE_LOCATIONS = [["Dargaville", "towns-cities/regions/northland/locations/dargaville", -35.933, 173.883], ["Kaikohe", "rural/regions/northland/locations/kaikohe", -35.398, 173.8], ["Kaitaia", "towns-cities/regions/northland/locations/kaitaia", -35.115, 173.264], ["Kaitaia Airport", "towns-cities/regions/northland/locations/kaitaia-airport", -35.066, 173.286], ["Kerikeri", "towns-cities/regions/northland/locations/kerikeri", -35.227, 173.947], ["Paihia", "towns-cities/regions/northland/locations/paihia", -35.281, 174.091], ["Russell", "towns-cities/regions/northland/locations/russell", -35.262, 174.122], ["Whangārei", "towns-cities/regions/northland/locations/whangarei", -35.732, 174.324], ["Auckland Central", "towns-cities/regions/auckland/locations/auckland", -36.847, 174.766], ["Hunua", "towns-cities/regions/auckland/locations/hunua", -37.083, 175.217], ["Kumeu", "rural/regions/auckland/locations/kumeu", -36.767, 174.567], ["Manukau", "towns-cities/regions/auckland/locations/manukau", -36.993, 174.88], ["North Shore", "towns-cities/regions/auckland/locations/north-shore", -36.8, 174.75], ["Pukekohe", "rural/regions/auckland/locations/pukekohe", -37.202, 174.904], ["Pōkeno", "towns-cities/regions/auckland/locations/pokeno", -37.245, 175.02], ["Tuakau", "towns-cities/regions/auckland/locations/tuakau", -37.27, 174.944], ["Waiheke Island", "towns-cities/regions/auckland/locations/waiheke-island", -36.8, 175.1], ["Waitakere", "towns-cities/regions/auckland/locations/waitakere", -36.851, 174.545], ["Warkworth", "rural/regions/auckland/locations/warkworth", -36.4, 174.667], ["Cambridge", "rural/regions/waikato/locations/cambridge", -37.892, 175.469], ["Hamilton", "towns-cities/regions/waikato/locations/hamilton", -37.783, 175.283], ["Huntly", "rural/regions/waikato/locations/huntly", -37.558, 175.16], ["Matamata", "rural/regions/waikato/locations/matamata", -37.811, 175.762], ["Morrinsville", "rural/regions/waikato/locations/morrinsville", -37.648, 175.52], ["Ngāruawāhia", "rural/regions/waikato/locations/ngaruawahia", -37.667, 175.156], ["Paeroa", "rural/regions/waikato/locations/paeroa", -38.383, 176.267], ["Putāruru", "rural/regions/waikato/locations/putaruru", -38.048, 175.78], ["Raglan", "rural/regions/waikato/locations/raglan", -37.8, 174.883], ["Te Aroha", "rural/regions/waikato/locations/te-aroha", -37.533, 175.75], ["Te Awamutu", "rural/regions/waikato/locations/te-awamutu", -38.008, 175.33], ["Tokoroa", "towns-cities/regions/waikato/locations/tokoroa", -38.233, 175.867], ["Piopio", "rural/regions/waitomo/locations/piopio", -38.467, 175.017], ["Te Kuiti", "towns-cities/regions/waitomo/locations/te-kuiti", -38.336, 175.17], ["Waitomo", "rural/regions/waitomo/locations/waitomo", -38.267, 175.1], ["Thames", "towns-cities/regions/coromandel/locations/thames", -37.138, 175.54], ["Waihi", "rural/regions/coromandel/locations/waihi", -37.383, 175.833], ["Waikawau Bay", "rural/regions/coromandel/locations/waikawau-bay", -36.614, 175.519], ["Whangamatā", "rural/regions/coromandel/locations/whangamata", -37.2, 175.867], ["Whitianga", "towns-cities/regions/coromandel/locations/whitianga", -36.833, 175.7], ["Ngongotahā", "towns-cities/regions/rotorua/locations/ngongotaha", -38.083, 176.2], ["Rotorua", "towns-cities/regions/rotorua/locations/rotorua", -38.139, 176.245], ["Katikati", "rural/regions/bay-of-plenty/locations/katikati", -37.55, 175.917], ["Kawerau", "rural/regions/bay-of-plenty/locations/kawerau", -38.1, 176.7], ["Mount Maunganui", "towns-cities/regions/bay-of-plenty/locations/mount-maunganui", -37.642, 176.186], ["Opotiki", "rural/regions/bay-of-plenty/locations/opotiki", -38.009, 177.287], ["Papamoa", "rural/regions/bay-of-plenty/locations/papamoa", -37.733, 176.283], ["Tauranga", "towns-cities/regions/bay-of-plenty/locations/tauranga", -37.686, 176.167], ["Te Puke", "rural/regions/bay-of-plenty/locations/te-puke", -37.778, 176.33], ["Whakatāne", "towns-cities/regions/bay-of-plenty/locations/whakatane", -37.959, 176.985], ["Ōhope", "towns-cities/regions/bay-of-plenty/locations/ohope", -37.975, 177.076], ["Ōmokoroa", "towns-cities/regions/bay-of-plenty/locations/omokoroa", -37.648, 176.035], ["Taupō", "towns-cities/regions/taupo/locations/taupo", -38.683, 176.083], ["Taupō Airport", "towns-cities/regions/taupo/locations/taupo-airport", -38.738, 176.08], ["Tūrangi", "rural/regions/taupo/locations/turangi", -38.99, 175.808], ["Gisborne", "towns-cities/regions/gisborne/locations/gisborne", -38.653, 178.004], ["Ruatoria", "rural/regions/gisborne/locations/ruatoria", -37.883, 178.333], ["Eastern Rangitaiki", "rural/regions/hawkes-bay/locations/eastern-rangitaiki", -38.03, 176.82], ["Hastings", "towns-cities/regions/hawkes-bay/locations/hastings", -39.638, 176.849], ["Havelock North", "towns-cities/regions/hawkes-bay/locations/havelock-north", -39.667, 176.883], ["Mahia", "rural/regions/hawkes-bay/locations/mahia", -39.087, 177.917], ["Napier", "towns-cities/regions/hawkes-bay/locations/napier", -39.493, 176.912], ["Napier Airport", "towns-cities/regions/hawkes-bay/locations/napier-airport", -39.47, 176.868], ["Waipukurau", "rural/regions/hawkes-bay/locations/waipukurau", -39.998, 176.56], ["Wairoa", "rural/regions/hawkes-bay/locations/wairoa", -39.038, 177.42], ["Eltham", "rural/regions/taranaki/locations/eltham", -39.429, 174.3], ["Hāwera", "rural/regions/taranaki/locations/hawera", -39.591, 174.283], ["Inglewood", "rural/regions/taranaki/locations/inglewood", -39.158, 174.18], ["New Plymouth", "towns-cities/regions/taranaki/locations/new-plymouth", -39.067, 174.083], ["New Plymouth Airport", "towns-cities/regions/taranaki/locations/new-plymouth-airport", -39.009, 174.179], ["Opunake", "rural/regions/taranaki/locations/opunake", -39.456, 173.858], ["Stratford", "rural/regions/taranaki/locations/stratford", -39.34, 174.284], ["Taumarunui", "towns-cities/regions/taumarunui/locations/taumarunui", -38.878, 175.26], ["Ohakune", "rural/regions/taihape/locations/ohakune", -39.408, 175.4], ["Waiouru", "rural/regions/taihape/locations/waiouru", -39.478, 175.668], ["Whanganui", "towns-cities/regions/wanganui/locations/wanganui", -39.933, 175.05], ["Whanganui Airport", "towns-cities/regions/wanganui/locations/wanganui-airport", -39.964, 175.025], ["Feilding", "rural/regions/manawatu/locations/feilding", -40.218, 175.54], ["Hunterville", "rural/regions/manawatu/locations/hunterville", -39.937, 175.568], ["Ohakea", "rural/regions/manawatu/locations/ohakea", -40.2, 175.4], ["Palmerston North", "towns-cities/regions/manawatu/locations/palmerston-north", -40.356, 175.611], ["Palmerston North Airport", "towns-cities/regions/manawatu/locations/palmerston-north-airport", -40.32, 175.617], ["Carterton", "rural/regions/wairarapa/locations/carterton", -41.018, 175.53], ["Castlepoint", "rural/regions/wairarapa/locations/castlepoint", -40.9, 176.217], ["Dannevirke", "towns-cities/regions/wairarapa/locations/dannevirke", -40.205, 176.101], ["Featherston", "rural/regions/wairarapa/locations/featherston", -41.108, 175.32], ["Martinborough", "rural/regions/wairarapa/locations/martinborough", -41.208, 175.43], ["Masterton", "towns-cities/regions/wairarapa/locations/masterton", -40.96, 175.657], ["Levin", "towns-cities/regions/kapiti-horowhenua/locations/levin", -40.633, 175.275], ["Paraparaumu", "towns-cities/regions/kapiti-horowhenua/locations/paraparaumu", -40.917, 175.017], ["Te Horo", "rural/regions/kapiti-horowhenua/locations/te-horo", -40.8, 175.1], ["Waikanae", "towns-cities/regions/kapiti-horowhenua/locations/waikanae", -40.883, 175.067], ["Ōtaki", "rural/regions/kapiti-horowhenua/locations/otaki", -40.758, 175.15], ["Judgeford", "rural/regions/wellington/locations/judgeford", -41.117, 174.933], ["Lower Hutt", "towns-cities/regions/wellington/locations/lower-hutt", -41.217, 174.917], ["Lyall Bay", "towns-cities/regions/wellington/locations/lyall-bay", -41.327, 174.794], ["Ohariu Valley", "rural/regions/wellington/locations/ohariu-valley", -41.197, 174.778], ["Porirua", "towns-cities/regions/wellington/locations/porirua", -41.133, 174.85], ["Upper Hutt", "towns-cities/regions/wellington/locations/upper-hutt", -41.138, 175.05], ["Wainuiomata", "towns-cities/regions/wellington/locations/wainuiomata", -41.267, 174.95], ["Wellington Central", "towns-cities/regions/wellington/locations/wellington", -41.288, 174.775], ["Blenheim", "towns-cities/regions/marlborough/locations/blenheim", -41.516, 173.953], ["Kaikōura", "towns-cities/regions/marlborough/locations/kaikoura", -42.417, 173.683], ["Kaikōura Airport", "towns-cities/regions/marlborough/locations/kaikoura-airport", -42.425, 173.604], ["Picton", "rural/regions/marlborough/locations/picton", -41.291, 174.008], ["Golden Bay", "rural/regions/nelson", -40.755, 172.897], ["Motueka", "towns-cities/regions/nelson/locations/motueka", -41.133, 173.017], ["Murchison", "rural/regions/nelson/locations/murchison", -41.8, 172.333], ["Nelson", "towns-cities/regions/nelson/locations/nelson", -41.271, 173.284], ["Richmond", "towns-cities/regions/nelson/locations/richmond", -41.333, 173.183], ["St Arnaud", "rural/regions/nelson/locations/st-arnaud", -42.048, 172.73], ["Takaka", "rural/regions/nelson/locations/takaka", -40.85, 172.8], ["Reefton", "towns-cities/regions/buller/locations/reefton", -42.117, 171.867], ["Westport", "towns-cities/regions/buller/locations/westport", -41.754, 171.604], ["Franz Josef", "rural/regions/westland/locations/franz-josef", -43.389, 170.182], ["Greymouth", "towns-cities/regions/westland/locations/greymouth", -42.467, 171.2], ["Haast", "rural/regions/westland/locations/haast", -43.883, 169.05], ["Hokitika", "towns-cities/regions/westland/locations/hokitika", -42.717, 170.967], ["Ashburton", "towns-cities/regions/canterbury-plains/locations/ashburton", -43.898, 171.73], ["Darfield", "rural/regions/canterbury-plains/locations/darfield", -43.483, 172.117], ["Kaiapoi", "rural/regions/canterbury-plains/locations/kaiapoi", -43.378, 172.64], ["Methven", "rural/regions/canterbury-plains/locations/methven", -43.633, 171.65], ["Pegasus", "rural/regions/canterbury-plains/locations/pegasus", -43.308, 172.69], ["Rakaia", "rural/regions/canterbury-plains/locations/rakaia", -43.75, 172.017], ["Temuka", "rural/regions/canterbury-plains/locations/temuka", -44.228, 171.28], ["Timaru", "towns-cities/regions/canterbury-plains/locations/timaru", -44.397, 171.254], ["Waimate", "rural/regions/canterbury-plains/locations/waimate", -44.728, 171.05], ["Waipara", "rural/regions/canterbury-plains/locations/waipara", -43.067, 172.75], ["Culverden", "rural/regions/canterbury-high-country/locations/culverden", -42.767, 172.85], ["Hanmer Springs", "rural/regions/canterbury-high-country/locations/hanmer-springs", -42.517, 172.817], ["Mount Cook", "towns-cities/regions/canterbury-high-country/locations/mount-cook", -43.595, 170.142], ["Omarama", "rural/regions/canterbury-high-country/locations/omarama", -44.488, 169.966], ["Twizel", "rural/regions/canterbury-high-country/locations/twizel", -44.258, 170.101], ["Banks Peninsula", "towns-cities/regions/christchurch/locations/banks-peninsula", -43.745, 172.867], ["Christchurch Central", "towns-cities/regions/christchurch/locations/christchurch", -43.53, 172.632], ["Eastern Suburbs", "towns-cities/regions/christchurch/locations/eastern-suburbs", -36.877, 174.914], ["Hilltop", "rural/regions/christchurch/locations/hill-top", -43.56, 172.715], ["Lincoln", "rural/regions/christchurch/locations/lincoln", -43.55, 172.601], ["Marshland", "rural/regions/christchurch/locations/marshlands", -43.483, 172.65], ["Port Hills", "towns-cities/regions/christchurch/locations/port-hills", -43.587, 172.73], ["Prebbleton", "towns-cities/regions/christchurch/locations/prebbleton", -43.583, 172.517], ["Rolleston", "towns-cities/regions/christchurch/locations/rolleston", -43.583, 172.383], ["Oamaru", "towns-cities/regions/north-otago/locations/oamaru", -45.098, 170.971], ["Oamaru Airport", "towns-cities/regions/north-otago/locations/oamaru-airport", -44.958, 171.08], ["Alexandra", "towns-cities/regions/central-otago/locations/alexandra", -45.248, 169.37], ["Cromwell", "rural/regions/central-otago/locations/cromwell", -45.038, 169.2], ["Dunedin", "towns-cities/regions/dunedin/locations/dunedin", -45.874, 170.504], ["Leith Saddle", "towns-cities/regions/dunedin/locations/leith-saddle", -45.8, 170.516], ["Middlemarch", "rural/regions/dunedin/locations/middlemarch", -45.517, 170.117], ["Mosgiel", "towns-cities/regions/dunedin/locations/mosgiel", -45.875, 170.347], ["Port Chalmers", "towns-cities/regions/dunedin/locations/port-chalmers", -45.817, 170.62], ["Waitati", "rural/regions/dunedin/locations/waitati", -45.75, 170.567], ["Balclutha", "rural/regions/clutha/locations/balclutha", -46.234, 169.75], ["Nugget Point", "rural/regions/clutha/locations/nugget-point", -46.448, 169.817], ["Glenorchy", "rural/regions/southern-lakes/locations/glenorchy", -44.85, 168.387], ["Lake Hayes", "rural/regions/southern-lakes/locations/lake-hayes", -44.981, 168.808], ["Queenstown", "towns-cities/regions/southern-lakes/locations/queenstown", -45.03, 168.663], ["Wānaka", "towns-cities/regions/southern-lakes/locations/wanaka", -44.7, 169.15], ["Gore", "towns-cities/regions/southland/locations/gore", -46.103, 168.944], ["Invercargill", "towns-cities/regions/southland/locations/invercargill", -46.4, 168.35], ["Lumsden", "rural/regions/southland/locations/lumsden", -45.733, 168.45], ["Milford Sound", "towns-cities/regions/southland/locations/milford-sound", -44.668, 167.92], ["Stewart Island", "rural/regions/southland/locations/stewart-island", -47.0, 167.833], ["Te Anau", "rural/regions/southland/locations/te-anau", -45.417, 167.717]];
