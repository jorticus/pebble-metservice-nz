// Timeline pins (and one-time notifications) for severe weather warnings and, if enabled, UV.
import { ALERT_PIN_DURATION_MIN, UV_ALERT_SETTING, WARNED_KEY, DAY_MS, tinyHash, localMidnight, localDate } from './const.js';
import { localOffsetMinutes } from './weather.js';

function insertAlertPin(pin, label) {
  if (typeof Pebble === 'undefined' || !Pebble || typeof Pebble.insertTimelinePin !== 'function') {
    return Promise.resolve(false);
  }
  try {
    return Promise.resolve(Pebble.insertTimelinePin(pin)).then(function () { return true; }, function (e) {
      console.log(label + ' pin failed: ' + ((e && e.message) || e));
      return false;
    });
  } catch (e) {
    console.log(label + ' pin failed: ' + ((e && e.message) || e));
    return Promise.resolve(false);
  }
}

export function readAlertState() {
  try {
    const raw = JSON.parse(localStorage.getItem(WARNED_KEY));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (e) {
    return {};
  }
}

export function writeAlertState(state) {
  try {
    localStorage.setItem(WARNED_KEY, JSON.stringify(state));
  } catch (e) {
    console.log('Alert state write failed: ' + e);
  }
}

function cleanWarningText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function firstDate(values) {
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v === 'string') {
      const t = Date.parse(v);
      if (isFinite(t)) return t;
    }
  }
  return null;
}

/** Timeline pins (and one-time notifications) for warnings and, if opted in, High+ UV. */
export function dispatchAlerts(place, data, uv, now) {
  const pending = [];
  const warned = readAlertState();

  if (Array.isArray(data.warnings)) {
    data.warnings.forEach(function (w) {
      const title = cleanWarningText(w.name || w.title || 'Weather warning');
      const text = cleanWarningText(w.text || w.statement || '');
      const period = cleanWarningText(w.threatPeriod || '');
      const id = 'ms-warn-' + tinyHash(place.path + '|' + title + '|' + period + '|' + text);
      const start = firstDate([w.validFrom, w.startTime, w.issuedAt]) || now;
      const stop = firstDate([w.validTo, w.endTime, w.expiresAt]);
      let duration = ALERT_PIN_DURATION_MIN;
      if (stop !== null && stop > start) duration = Math.max(1, Math.round((stop - start) / 60000));
      const isNew = !warned[id];
      const pin = {
        id: id,
        time: new Date(start).toISOString(),
        duration: duration,
        layout: {
          type: 'genericPin',
          title: title,
          subtitle: period || place.name,
          body: text || title,
          tinyIcon: 'system://images/GENERIC_WARNING',
        },
      };
      if (isNew) {
        pin.createNotification = {
          layout: {
            type: 'genericNotification',
            title: title,
            subtitle: place.name,
            body: text || title,
            tinyIcon: 'system://images/GENERIC_WARNING',
          },
        };
      }
      pending.push(insertAlertPin(pin, 'Warning').then(function (ok) {
        if (ok && isNew) { warned[id] = now; return true; }
        return false;
      }));
    });
  }

  let uvAlerts = false;
  try { uvAlerts = localStorage.getItem(UV_ALERT_SETTING) === '1'; } catch (e) { uvAlerts = false; }
  if (uvAlerts && uv && uv.value >= 7) {
    const offset = localOffsetMinutes(data, now);
    const midnight = localMidnight(now, offset) + (uv.nextDay ? DAY_MS : 0);
    const dateKey = localDate(midnight, offset);
    const dayName = uv.nextDay ? 'tomorrow' : 'today';
    const uid = 'ms-uv-' + tinyHash(place.path + '|' + dateKey);
    const isNewUv = !warned[uid];
    const label = uv.label ? uv.label + ' (UV ' + Math.round(uv.value) + ')' : 'UV ' + Math.round(uv.value);
    const uvTitle = 'High UV ' + dayName;
    const uvPin = {
      id: uid,
      time: new Date(midnight).toISOString(),
      duration: ALERT_PIN_DURATION_MIN,
      layout: {
        type: 'genericPin',
        title: uvTitle,
        subtitle: place.name,
        body: label + ' — protect your skin if outside.',
        tinyIcon: 'system://images/TIMELINE_SUN',
      },
    };
    if (isNewUv) {
      uvPin.createNotification = {
        layout: {
          type: 'genericNotification',
          title: uvTitle,
          subtitle: place.name,
          body: label,
          tinyIcon: 'system://images/TIMELINE_SUN',
        },
      };
    }
    pending.push(insertAlertPin(uvPin, 'UV').then(function (ok) {
      if (ok && isNewUv) { warned[uid] = now; return true; }
      return false;
    }));
  }

  return Promise.all(pending).then(function (results) {
    const inserted = results.some(function (ok) { return ok; });
    if (inserted) writeAlertState(warned);
    return inserted;
  }).catch(function (e) {
    console.log('Alert dispatch failed: ' + ((e && e.message) || e));
    return false;
  });
}
