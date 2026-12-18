const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '../dist/plugin/index.js'), 'utf8');
const PACKAGE = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

const fixture = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
const FIXTURES = {
  location: fixture('location.json'),
  location7: fixture('location-7days.json'),
  current: fixture('currentConditions.json'),
  graph48: fixture('graph48.json'),
  sevenDay: fixture('sevenDay.json'),
  twoDay: fixture('twoDay.json'),
  integrations: fixture('integrations.json'),
  warnings: fixture('warnings.json'),
};

const NOW = Date.parse('2026-12-18T03:10:00Z'); // 16:10 NZDT, Friday 2026-12-18
const MIDNIGHT = Date.parse('2026-12-18T00:00:00+13:00');
const TTL_MS = 20 * 60 * 1000;
const STALE_GRACE_MS = 5 * 60 * 1000;

const plain = (value) => JSON.parse(JSON.stringify(value));

const AUCKLAND = {
  instanceId: 'auc',
  properties: {
    name: { shortText: { text: 'Auckland Central' } },
    latitude: { numericValue: { value: -36.8472 } },
    longitude: { numericValue: { value: 174.7655 } },
    current: { boolean: { value: false } },
  },
};

function fixtureFor(url) {
  if (url.includes('warnings-service/')) return 'warnings';
  if (url.includes('/module/currentConditions/')) return 'current';
  if (url.includes('/module/48hourGraph/')) return 'graph48';
  if (url.includes('/module/sevenDayForecast/')) return 'sevenDay';
  if (url.includes('/module/twoDayForecast/')) return 'twoDay';
  if (url.includes('/module/integrations/')) return 'integrations';
  if (/\/locations\/[^/]+\/7-days$/.test(url)) return 'location7';
  if (/\/locations\/[^/]+$/.test(url)) return 'location';
  throw new Error('Unexpected URL in test fetch mock: ' + url);
}

function createHarness(options = {}) {
  let nowMs = options.now === undefined ? NOW : options.now;
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(nowMs);
      else super(...args);
    }
    static now() { return nowMs; }
  }

  const local = new Map();
  if (options.storage) Object.keys(options.storage).forEach((k) => local.set(k, String(options.storage[k])));

  const state = {
    locations: options.locations === undefined ? [AUCKLAND] : options.locations,
    locationsError: options.locationsError || null,
    units: options.units || { temperature: '°C', wind: 'km/h' },
    coords: options.coords || { latitude: -36.8472, longitude: 174.7655 },
    geoError: options.geoError || null,
    fetchFailure: options.fetchFailure || null,
    warningsFixture: options.warningsFixture || null,
    integrationsFixture: options.integrationsFixture || null,
    twoDayFixture: options.twoDayFixture || null,
    sevenDayFixture: options.sevenDayFixture || null,
    currentFixture: options.currentFixture || null,
    graphFixture: options.graphFixture || null,
    fetchCount: 0,
    urls: [],
    refreshCalls: [],
    geoRequests: 0,
    pins: [],
    notifications: [],
    pinError: null,
  };

  const handlers = {};
  const fetch = async (url) => {
    state.fetchCount += 1;
    state.urls.push(url);
    const fail = state.fetchFailure;
    if (fail === 'all' || (Array.isArray(fail) && fail.some((part) => url.includes(part)))) {
      throw new TypeError('fetch failed: ' + url);
    }
    const sample = fixtureFor(url);
    const body = sample === 'warnings' && state.warningsFixture ? state.warningsFixture
      : sample === 'integrations' && state.integrationsFixture ? state.integrationsFixture
      : sample === 'twoDay' && state.twoDayFixture ? state.twoDayFixture
      : sample === 'sevenDay' && state.sevenDayFixture ? state.sevenDayFixture
      : sample === 'current' && state.currentFixture ? state.currentFixture
      : sample === 'graph48' && state.graphFixture ? state.graphFixture
      : FIXTURES[sample];
    return {
      ok: true,
      status: 200,
      url,
      json: async () => JSON.parse(JSON.stringify(body)),
    };
  };

  const context = {
    console: { log() {}, error() {}, warn() {}, debug() {} },
    setTimeout,
    clearTimeout,
    btoa: (binary) => Buffer.from(binary, 'binary').toString('base64'),
    atob: (encoded) => Buffer.from(encoded, 'base64').toString('binary'),
    Date: FakeDate,
    fetch,
    navigator: {
      geolocation: {
        getCurrentPosition(success, failure) {
          state.geoRequests += 1;
          if (state.geoError) failure(state.geoError);
          else success({ coords: { latitude: state.coords.latitude, longitude: state.coords.longitude } });
        },
      },
    },
    localStorage: {
      getItem: (k) => (local.has(k) ? local.get(k) : null),
      setItem: (k, v) => local.set(k, String(v)),
      removeItem: (k) => local.delete(k),
      key: (i) => Array.from(local.keys())[i] ?? null,
      get length() { return local.size; },
    },
    Pebble: {
      registerSourceHandler: (h) => { handlers.source = h; },
      subscribeSource() {},
      refreshSources(...args) { state.refreshCalls.push(args); },
      insertTimelinePin(pin) {
        if (state.pinError) return Promise.reject(state.pinError);
        state.pins.push(pin);
        if (pin && pin.createNotification) state.notifications.push(pin.createNotification);
        return Promise.resolve();
      },
      readSource: async (selector) => {
        if (selector && selector.item === 'weather_location') {
          if (state.locationsError) throw state.locationsError;
          return { instances: state.locations || [] };
        }
        if (selector && selector.item === 'units') {
          return {
            instances: [{
              properties: {
                temperature: { shortText: { text: state.units.temperature } },
                wind_speed: { shortText: { text: state.units.wind } },
              },
            }],
          };
        }
        throw new Error('Unexpected readSource selector: ' + JSON.stringify(selector));
      },
    },
  };

  vm.createContext(context);
  vm.runInContext(SOURCE, context);

  const request = (req) => new Promise((resolve) => {
    handlers.source(req || {}, {
      data: (payload) => resolve({ data: payload }),
      error: (code, message) => resolve({ error: { code, message } }),
    });
  });

  return {
    context, handlers, state, local, request,
    now: () => nowMs,
    advance: (ms) => { nowMs += ms; },
    setNow: (ms) => { nowMs = ms; },
  };
}

// ---------------------------------------------------------------- happy path

test('happy path: Auckland Central returns expected values from fixtures', async () => {
  const h = createHarness();
  const reply = await h.request({ category: 'weather', item: 'location' });
  assert.ok(reply.data, 'expected data, got ' + JSON.stringify(reply.error));
  const data = reply.data;
  assert.equal(data.validUntilMs, NOW + TTL_MS);
  assert.equal(data.instances.length, 1);
  const instance = data.instances[0];
  assert.equal(instance.instanceId, 'auc');
  const props = instance.properties;

  assert.equal(props.name.shortText.text, 'Auckland Central');
  assert.equal(props.temperature.numericValue.value, 25.3);
  assert.equal(props.temperature.numericValue.unit, '°C');
  assert.equal(props.temperature.shortText.text, '25°C');
  assert.equal(props.feels_like.numericValue.value, 25);
  assert.equal(props.high.numericValue.value, 25);
  assert.equal(props.low.numericValue.value, 18);
  assert.equal(props.condition.shortText.text, 'Few showers');
  assert.equal(props.condition.longText.text, 'Few showers');
  assert.equal(props.condition_code.longText.text, 'light_rain');
  assert.equal(props.humidity.numericValue.value, 58);
  assert.equal(props.wind_speed.numericValue.value, 15);
  assert.equal(props.wind_speed.shortText.text, '15 km/h');
  assert.equal(props.wind_direction.numericValue.value, 225);
  assert.equal(props.utc_offset.numericValue.value, 780);
  const sunrise = Math.round(Date.parse('2026-12-18T05:56:00+13:00') / 1000);
  const sunset = Math.round(Date.parse('2026-12-18T20:39:00+13:00') / 1000);
  assert.equal(props.sunrise.timestamp.value, sunrise);
  assert.equal(props.sunset.timestamp.value, sunset);
  assert.deepEqual(plain(props.uv_index), {
    numericValue: { value: 5, unit: '', min: 0, max: 12 },
    shortText: { text: '5' },
    longText: { text: 'Moderate (UV 5)' },
  });
  assert.equal('precipitation' in props, false);

  const hourly = props.hourly_temperature.series;
  assert.equal(hourly.start, MIDNIGHT / 1000);
  assert.equal(hourly.stepSec, 3600);
  assert.equal(hourly.numericValue.values.length, 48);
  assert.equal(hourly.numericValue.values[0], null);
  assert.equal(hourly.numericValue.values[1], 14.7);
  assert.equal(hourly.shortText.values[1], '15°C');
  const hourlyCondition = props.hourly_condition.series;
  assert.equal(hourlyCondition.shortText.values.length, 48);
  assert.equal(hourlyCondition.shortText.values[0], 'Few showers');
  assert.equal(props.hourly_condition_code.series.longText.values[47], 'light_rain');
  const hourlyPrecip = props.hourly_precipitation_amount.series;
  assert.equal(hourlyPrecip.numericValue.values.length, 48);
  assert.equal(hourlyPrecip.numericValue.values[0], null);

  assert.deepEqual(plain(props.daily_high.series.numericValue.values), [25, 25, 22, 22, 21, 22, 23]);
  assert.deepEqual(plain(props.daily_low.series.numericValue.values), [18, 16, 16, 16, 15, 15, 15]);
  assert.deepEqual(plain(props.daily_condition_code.series.longText.values), [
    'light_rain', 'light_rain', 'partly_cloudy', 'light_rain', 'partly_cloudy', 'partly_cloudy', 'partly_cloudy',
  ]);
  assert.deepEqual(plain(props.daily_condition.series.shortText.values), [
    'Few showers', 'Few showers', 'Partly cloudy', 'Showers', 'Partly cloudy', 'Partly cloudy', 'Partly cloudy',
  ]);
  const days = FIXTURES.sevenDay.days;
  assert.deepEqual(plain(props.daily_sunrise.series.timestamp.values),
    days.map((d) => Math.round(Date.parse(d.forecasts[0].sunrise) / 1000)));
  assert.deepEqual(plain(props.daily_sunset.series.timestamp.values),
    days.map((d) => Math.round(Date.parse(d.forecasts[0].sunset) / 1000)));

  // extras populated from fixtures
  assert.equal(props.wind_gust.numericValue.value, 19);
  assert.equal(props.wind_strength.shortText.text, 'Moderate');
  assert.equal(props.pressure.numericValue.value, 1016);
  assert.equal(props.pressure_trend.shortText.text, 'stable');
  assert.ok(props.forecast_text.longText.text.includes('Mainly fine'));
  assert.equal(props.tomorrow_condition.shortText.text, 'Few showers');
  assert.equal(props.tomorrow_high.numericValue.value, 25);
  assert.equal(props.tomorrow_low.numericValue.value, 16);
  assert.equal(props.breakdown_afternoon.shortText.text, 'Few showers');
  assert.equal(props.fire_danger.shortText.text, 'Moderate');
  assert.ok(props.fire_season.shortText.text.includes('Open'));
  assert.ok(props.drying.shortText.text.length > 0);
  assert.equal(props.issued_at.timestamp.value, Math.round(Date.parse(days[0].issuedAt) / 1000));
});

test('manifest: every returned property and shape is declared in package.json', async () => {
  const h = createHarness();
  const reply = await h.request({ iconPixelSize: { w: 32, h: 32 } });
  assert.ok(reply.data, JSON.stringify(reply.error));
  const declared = PACKAGE.pebble.plugin.sources[0].properties;
  const props = reply.data.instances[0].properties;
  const violations = [];
  for (const [name, value] of Object.entries(props)) {
    const shapes = declared[name];
    if (!shapes) { violations.push(name + ': property not declared'); continue; }
    if (Object.prototype.hasOwnProperty.call(value, 'series')) {
      if (!shapes.every((s) => s.startsWith('series.'))) violations.push(name + ': declared as non-series');
      const allowed = shapes.map((s) => s.slice('series.'.length));
      for (const key of Object.keys(value.series)) {
        if (key === 'start' || key === 'stepSec') continue;
        if (!allowed.includes(key)) violations.push(name + ': series.' + key + ' not declared');
      }
    } else {
      if (shapes.every((s) => s.startsWith('series.'))) violations.push(name + ': declared as series');
      for (const key of Object.keys(value)) {
        if (!shapes.includes(key)) violations.push(name + ': ' + key + ' not declared');
      }
    }
  }
  assert.deepEqual(violations, [], violations.join('; '));
  assert.equal(PACKAGE.pebble.plugin.script, 'dist/plugin/index.js');
  assert.equal('configPage' in PACKAGE.pebble, false);
});

// ---------------------------------------------------------------- units

test('units: °F and mph convert display text while numericValue stays metric', async () => {
  const h = createHarness({ units: { temperature: '°F', wind: 'mph' } });
  const reply = await h.request({});
  assert.ok(reply.data, JSON.stringify(reply.error));
  const props = reply.data.instances[0].properties;
  assert.equal(props.temperature.shortText.text, '78°F');
  assert.equal(props.temperature.numericValue.value, 25.3);
  assert.equal(props.temperature.numericValue.unit, '°C');
  assert.equal(props.feels_like.shortText.text, '77°F');
  assert.equal(props.high.shortText.text, '77°F');
  assert.equal(props.low.shortText.text, '64°F');
  assert.equal(props.wind_speed.shortText.text, '9 mph');
  assert.equal(props.wind_speed.numericValue.value, 15);
  assert.equal(props.hourly_temperature.series.shortText.values[1], '58°F');
  assert.deepEqual(plain(props.daily_high.series.shortText.values), ['77°F', '77°F', '72°F', '72°F', '70°F', '72°F', '73°F']);
});

test('units: missing units source falls back to metric', async () => {
  const h = createHarness();
  h.context.Pebble.readSource = async (selector) => {
    if (selector.item === 'weather_location') return { instances: [AUCKLAND] };
    throw new Error('units unavailable');
  };
  const reply = await h.request({});
  assert.ok(reply.data, JSON.stringify(reply.error));
  assert.equal(reply.data.instances[0].properties.temperature.shortText.text, '25°C');
});

// ---------------------------------------------------------------- icons

test('icons: iconPixelSize draws 4bpp glyphs with expected palettes', async () => {
  const h = createHarness();
  const reply = await h.request({ iconPixelSize: { w: 32, h: 32 } });
  assert.ok(reply.data, JSON.stringify(reply.error));
  const props = reply.data.instances[0].properties;
  const icon = props.condition.icon;
  const image = props.condition.image;
  assert.equal(icon.width, 32);
  assert.deepEqual([...Buffer.from(icon.palette, 'base64')], [0x00, 0xC0]);
  assert.deepEqual([...Buffer.from(image.palette, 'base64')], [0x00, 0xC7, 0xFF]);
  assert.equal(Buffer.from(icon.pixels, 'base64').length, 512);
  assert.equal(Buffer.from(image.pixels, 'base64').length, 512);
  const hourly = props.hourly_condition.series;
  assert.equal(hourly.icon.values.length, 48);
  assert.equal(hourly.image.values.length, 48);
  assert.deepEqual(plain(hourly.image.values[0]), plain(image));
  assert.deepEqual([...Buffer.from(props.daily_condition.series.image.values[2].palette, 'base64')], [0x00, 0xF8, 0xFF]);

  const h2 = createHarness();
  const reply2 = await h2.request({});
  const props2 = reply2.data.instances[0].properties;
  assert.equal('icon' in props2.condition, false);
  assert.equal('image' in props2.condition, false);
  assert.equal('icon' in props2.hourly_condition.series, false);
  assert.equal('icon' in props2.daily_condition.series, false);
});

// ---------------------------------------------------------------- filtering

test('request.properties: filters optional/grouped properties but keeps required provider fields', async () => {
  const h = createHarness();
  const reply = await h.request({ properties: ['temperature', 'hourly_temperature'] });
  assert.ok(reply.data, JSON.stringify(reply.error));
  const props = reply.data.instances[0].properties;
  assert.equal(props.temperature.numericValue.value, 25.3);
  assert.ok(props.hourly_temperature);
  assert.equal('hourly_condition' in props, false);
  assert.equal('hourly_condition_code' in props, false);
  assert.equal('uv_index' in props, false);
  assert.equal('humidity' in props, false);
  assert.equal('warnings' in props, false);
  for (const required of ['temperature', 'condition_code', 'utc_offset', 'high', 'low',
    'daily_high', 'daily_low', 'daily_condition_code', 'daily_sunrise', 'daily_sunset']) {
    assert.ok(props[required], 'required ' + required + ' present');
  }
});

// ---------------------------------------------------------------- caching/errors

test('caching: within TTL no fetch; after TTL refetch with normal validity', async () => {
  const h = createHarness();
  const first = await h.request({});
  assert.ok(first.data);
  assert.equal(h.state.fetchCount, 8);
  h.advance(5 * 60 * 1000);
  const second = await h.request({});
  assert.ok(second.data);
  assert.equal(h.state.fetchCount, 8);
  assert.equal(second.data.validUntilMs, NOW + TTL_MS);
  h.setNow(NOW + TTL_MS + 60 * 1000);
  const third = await h.request({});
  assert.ok(third.data);
  assert.equal(h.state.fetchCount, 16);
  assert.equal(third.data.validUntilMs, h.now() + TTL_MS);
});

test('stale cache: failed refetch serves cached data with grace validity', async () => {
  const h = createHarness();
  assert.ok((await h.request({})).data);
  h.advance(TTL_MS + 60 * 1000);
  h.state.fetchFailure = 'all';
  const second = await h.request({});
  assert.ok(second.data, JSON.stringify(second.error));
  assert.equal(second.data.validUntilMs, h.now() + STALE_GRACE_MS);
  assert.equal(second.data.instances[0].properties.temperature.numericValue.value, 25.3);
});

test('failure: no cache and fetch failing yields PLUGIN_UNAVAILABLE', async () => {
  const h = createHarness({ fetchFailure: 'all' });
  const reply = await h.request({});
  assert.equal(reply.data, undefined);
  assert.equal(reply.error.code, 'PLUGIN_UNAVAILABLE');
  assert.equal(reply.error.message, 'Could not reach MetService.');
});

// ---------------------------------------------------------------- geolocation/outside NZ

test('geolocation: no saved location and denied gives PERMISSION_DENIED', async () => {
  const h = createHarness({ locations: [], geoError: { code: 1, message: 'User denied Geolocation' } });
  const reply = await h.request({});
  assert.equal(reply.error.code, 'PERMISSION_DENIED');
  assert.equal(reply.error.message, 'Location permission is needed to find the weather near you.');
  assert.equal(h.state.fetchCount, 0);
});

test('geolocation fallback: current position resolves nearest Auckland', async () => {
  const h = createHarness({ locations: [], coords: { latitude: -36.8472, longitude: 174.7655 } });
  const reply = await h.request({});
  assert.ok(reply.data, JSON.stringify(reply.error));
  assert.equal(reply.data.instances[0].instanceId, 'current');
  assert.equal(reply.data.instances[0].properties.name.shortText.text, 'Current location');
  assert.ok(h.state.urls.some((u) => u.endsWith('/towns-cities/regions/auckland/locations/auckland')));
});

test('outside NZ: London omitted, only London yields PLUGIN_UNAVAILABLE', async () => {
  const london = {
    instanceId: 'london',
    properties: {
      name: { shortText: { text: 'London' } },
      latitude: { numericValue: { value: 51.5074 } },
      longitude: { numericValue: { value: -0.1278 } },
      current: { boolean: { value: false } },
    },
  };
  let h = createHarness({ locations: [london, AUCKLAND] });
  let reply = await h.request({});
  assert.deepEqual(plain(reply.data.instances.map((i) => i.instanceId)), ['auc']);
  h = createHarness({ locations: [london] });
  reply = await h.request({});
  assert.equal(reply.error.code, 'PLUGIN_UNAVAILABLE');
  assert.equal(reply.error.message, 'MetService only covers New Zealand.');
});

// ---------------------------------------------------------------- warnings & alerts

test('warnings: formatting and empty omission', async () => {
  let h = createHarness({
    warningsFixture: {
      warnings: [
        { name: 'Strong Wind Watch', text: 'Strong winds may affect the region.', threatPeriod: '10pm tonight to 6am Sat' },
        { name: 'Heavy Rain Watch', text: 'Heavy rain possible.', threatPeriod: 'Tomorrow' },
      ],
    },
  });
  let reply = await h.request({});
  let props = reply.data.instances[0].properties;
  assert.equal(props.warnings.longText.text,
    'Strong Wind Watch (10pm tonight to 6am Sat): Strong winds may affect the region.\nHeavy Rain Watch (Tomorrow): Heavy rain possible.');
  assert.equal(props.warnings_summary.longText.text, '2 warnings: Strong Wind Watch, Heavy Rain Watch');

  h = createHarness({ warningsFixture: { warnings: [{ name: 'Strong Wind Watch', text: 'Wind.' }] } });
  reply = await h.request({});
  assert.equal(reply.data.instances[0].properties.warnings_summary.longText.text, '1 warning: Strong Wind Watch');

  h = createHarness();
  reply = await h.request({});
  assert.equal('warnings' in reply.data.instances[0].properties, false);
  assert.equal('warnings_summary' in reply.data.instances[0].properties, false);
});

test('alerts: warning pin + one-time notification', async () => {
  const h = createHarness({
    warningsFixture: {
      warnings: [{
        name: 'Strong Wind Watch', text: 'Strong winds may affect the region.',
        threatPeriod: '10pm tonight to 6am Sat',
        startTime: '2026-12-18T09:00:00Z', endTime: '2026-12-18T18:00:00Z',
      }],
    },
  });
  await h.request({});
  assert.equal(h.state.pins.length, 1);
  const pin = h.state.pins[0];
  assert.match(pin.id, /^ms-warn-/);
  assert.equal(pin.time, '2026-12-18T09:00:00.000Z');
  assert.equal(pin.duration, 540);
  assert.equal(pin.layout.title, 'Strong Wind Watch');
  assert.equal(h.state.notifications.length, 1);
  await h.request({});
  assert.equal(h.state.pins.length, 2);
  assert.equal('createNotification' in h.state.pins[1], false);
});

test('alerts: UV opt-in only, High+ pins use ms-uv- ids', async () => {
  const integrations = fixture('integrations.json');
  integrations.uv.sunProtection.uvAlertLevel = 'High';
  const off = createHarness({ integrationsFixture: integrations });
  await off.request({});
  assert.equal(off.state.pins.length, 0);

  const on = createHarness({ integrationsFixture: integrations });
  on.local.set('metservice.alerts.uv', '1');
  await on.request({});
  assert.equal(on.state.pins.length, 1);
  assert.match(on.state.pins[0].id, /^ms-uv-/);
  assert.equal(on.state.pins[0].layout.title, 'High UV today');
  assert.equal(on.state.pins[0].layout.body, 'High (UV 7) — protect your skin if outside.');
  assert.equal(on.state.notifications.length, 1);
  await on.request({});
  assert.equal(on.state.notifications.length, 1);
});

test('alerts: "Not dangerous until tomorrow" UV schedules tomorrow', async () => {
  const integrations = fixture('integrations.json');
  integrations.uv.sunProtection.uvAlertLevel = 'Not dangerous until tomorrow';
  integrations.uv.sunProtection.status = 'status-high';
  const h = createHarness({ integrationsFixture: integrations });
  h.local.set('metservice.alerts.uv', '1');
  await h.request({});
  assert.equal(h.state.pins.length, 1);
  assert.equal(h.state.pins[0].layout.title, 'High UV tomorrow');
  assert.equal(h.state.pins[0].time, new Date(MIDNIGHT + 24 * 3600 * 1000).toISOString());
});

test('alerts: missing insertTimelinePin does not throw', async () => {
  const h = createHarness({
    warningsFixture: { warnings: [{ name: 'Wind', text: 'Windy', threatPeriod: 'Tonight' }] },
  });
  delete h.context.Pebble.insertTimelinePin;
  const reply = await h.request({});
  assert.ok(reply.data);
});

// ---------------------------------------------------------------- provider fields fallback

test('provider fields: missing sevenDay/sun still serves required fields from observations/graph', async () => {
  const h = createHarness({ sevenDayFixture: null, graphFixture: null });
  h.context.fetch = async (url) => {
    h.state.fetchCount += 1;
    if (url.includes('/module/sevenDayForecast/') || url.includes('/module/48hourGraph/')) {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    const sample = fixtureFor(url);
    const body = FIXTURES[sample];
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) };
  };
  const reply = await h.request({ properties: ['temperature'] });
  assert.ok(reply.data, JSON.stringify(reply.error));
  const props = reply.data.instances[0].properties;
  for (const name of ['temperature', 'condition', 'condition_code', 'utc_offset', 'high', 'low',
    'daily_high', 'daily_low', 'daily_condition_code', 'daily_sunrise', 'daily_sunset']) {
    assert.ok(props[name], 'expected ' + name);
  }
  const values = props.daily_high.series.numericValue.values;
  assert.ok(values.length >= 1 && typeof values[0] === 'number');
});
