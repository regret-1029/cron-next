'use strict';

// Zero-dependency 5-field cron parser, explainer and next-fire calculator.
// Fields: minute hour day-of-month month day-of-week.
// Supports *, lists (1,15), ranges (9-17), steps (*/15, 9-17/2),
// month names (JAN-DEC) and weekday names (SUN-SAT, 0 and 7 = Sunday),
// plus the aliases @yearly @annually @monthly @weekly @daily @midnight @hourly.

const MONTH_NAMES = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const DOW_NAMES = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
const ALIASES = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const FIELDS = [
  { key: 'minute', label: 'minute', min: 0, max: 59, names: null },
  { key: 'hour', label: 'hour', min: 0, max: 23, names: null },
  { key: 'dayOfMonth', label: 'day of month', min: 1, max: 31, names: null },
  { key: 'month', label: 'month', min: 1, max: 12, names: MONTH_NAMES },
  { key: 'dayOfWeek', label: 'day of week', min: 0, max: 7, names: DOW_NAMES },
];

function parseValue(token, field) {
  const upper = token.toUpperCase();
  if (field.names && Object.prototype.hasOwnProperty.call(field.names, upper)) {
    return field.names[upper];
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`invalid ${field.label} value "${token}"`);
  }
  const value = Number(token);
  if (value < field.min || value > field.max) {
    throw new Error(`${field.label} value ${value} out of range ${field.min}-${field.max}`);
  }
  return value;
}

function parseField(text, field) {
  const values = new Set();
  for (const part of text.split(',')) {
    if (part === '') throw new Error(`empty item in ${field.label} field "${text}"`);
    const [rangeText, stepText, ...extra] = part.split('/');
    if (extra.length > 0) throw new Error(`invalid ${field.label} item "${part}"`);
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) {
        throw new Error(`invalid step "${stepText}" in ${field.label} field`);
      }
      step = Number(stepText);
    }
    let lo;
    let hi;
    if (rangeText === '*') {
      lo = field.min;
      hi = field.key === 'dayOfWeek' ? 6 : field.max;
    } else if (rangeText.includes('-')) {
      const [a, b, ...rest] = rangeText.split('-');
      if (rest.length > 0 || a === '' || b === '') {
        throw new Error(`invalid ${field.label} range "${rangeText}"`);
      }
      lo = parseValue(a, field);
      hi = parseValue(b, field);
      if (lo > hi) throw new Error(`${field.label} range "${rangeText}" starts after it ends`);
    } else {
      lo = parseValue(rangeText, field);
      // "5/15" means 5-max step 15 in standard cron.
      hi = stepText !== undefined ? (field.key === 'dayOfWeek' ? 6 : field.max) : lo;
    }
    for (let v = lo; v <= hi; v += step) {
      values.add(field.key === 'dayOfWeek' && v === 7 ? 0 : v);
    }
  }
  return { values: [...values].sort((a, b) => a - b), restricted: text !== '*' };
}

function parseCron(expression) {
  if (typeof expression !== 'string' || expression.trim() === '') {
    throw new Error('empty cron expression');
  }
  let expr = expression.trim();
  const alias = ALIASES[expr.toLowerCase()];
  if (alias) expr = alias;
  else if (expr.startsWith('@')) throw new Error(`unknown alias "${expr}"`);
  const parts = expr.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`expected 5 fields (minute hour day-of-month month day-of-week), got ${parts.length}`);
  }
  const parsed = {};
  FIELDS.forEach((field, i) => {
    parsed[field.key] = parseField(parts[i], field);
  });
  parsed.expression = parts.join(' ');
  return parsed;
}

function matches(parsed, date) {
  if (!parsed.minute.values.includes(date.getMinutes())) return false;
  if (!parsed.hour.values.includes(date.getHours())) return false;
  if (!parsed.month.values.includes(date.getMonth() + 1)) return false;
  // Standard cron: when both day fields are restricted, either may match.
  const domMatch = parsed.dayOfMonth.values.includes(date.getDate());
  const dowMatch = parsed.dayOfWeek.values.includes(date.getDay());
  if (parsed.dayOfMonth.restricted && parsed.dayOfWeek.restricted) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

// Next `count` fire times strictly after `from` (a Date), in local time.
// Minute-by-minute scan with month/day skipping; capped at ~5 years ahead.
function nextRuns(parsed, from, count) {
  const results = [];
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  const limit = new Date(from.getTime());
  limit.setFullYear(limit.getFullYear() + 5);
  while (results.length < count && cursor <= limit) {
    if (!parsed.month.values.includes(cursor.getMonth() + 1)) {
      cursor.setDate(1);
      cursor.setHours(0, 0, 0, 0);
      cursor.setMonth(cursor.getMonth() + 1);
      continue;
    }
    const domMatch = parsed.dayOfMonth.values.includes(cursor.getDate());
    const dowMatch = parsed.dayOfWeek.values.includes(cursor.getDay());
    const dayOk = parsed.dayOfMonth.restricted && parsed.dayOfWeek.restricted
      ? domMatch || dowMatch
      : domMatch && dowMatch;
    if (!dayOk) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (!parsed.hour.values.includes(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (!parsed.minute.values.includes(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1);
      continue;
    }
    results.push(new Date(cursor.getTime()));
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return results;
}

const MONTH_LABELS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function describeField(parsedField, field) {
  if (!parsedField.restricted) return null;
  const values = parsedField.values;
  const label = (v) => {
    if (field.key === 'month') return MONTH_LABELS[v - 1];
    if (field.key === 'dayOfWeek') return DOW_LABELS[v];
    return String(v);
  };
  return values.map(label).join(', ');
}

function explain(parsed) {
  const minutes = parsed.minute.values;
  const hours = parsed.hour.values;
  let timePart;
  if (!parsed.minute.restricted && !parsed.hour.restricted) {
    timePart = 'every minute';
  } else if (minutes.length === 1 && hours.length === 1) {
    timePart = `at ${pad2(hours[0])}:${pad2(minutes[0])}`;
  } else if (!parsed.hour.restricted && minutes.length > 0) {
    timePart = `at minute ${minutes.join(', ')} of every hour`;
  } else if (!parsed.minute.restricted) {
    timePart = `every minute of hour ${hours.join(', ')}`;
  } else {
    timePart = `at minute ${minutes.join(', ')} of hour ${hours.join(', ')}`;
  }
  const parts = [timePart];
  const dom = describeField(parsed.dayOfMonth, FIELDS[2]);
  const dow = describeField(parsed.dayOfWeek, FIELDS[4]);
  if (dom && dow) parts.push(`on day ${dom} of the month or on ${dow}`);
  else if (dom) parts.push(`on day ${dom} of the month`);
  else if (dow) parts.push(`on ${dow}`);
  const month = describeField(parsed.month, FIELDS[3]);
  if (month) parts.push(`in ${month}`);
  return parts.join(', ');
}

module.exports = { parseCron, matches, nextRuns, explain, ALIASES };
