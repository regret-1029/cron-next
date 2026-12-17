#!/usr/bin/env node
'use strict';

const { parseCron, nextRuns, explain } = require('../lib/cron');

const HELP = `cron-next — explain a cron expression and preview its next fire times

Usage:
  cron-next "<expression>" [options]

Options:
  -n, --count <N>     how many upcoming runs to show (default 5)
      --from <ISO>    start from this time instead of now
      --json          machine-readable output
  -h, --help          show this help

Examples:
  cron-next "51 9 * * *"
  cron-next "*/15 9-17 * * MON-FRI" -n 10
  cron-next "@weekly" --from 2026-12-17T09:51:00
  cron-next "0 0 29 2 *" --json

Fields: minute hour day-of-month month day-of-week.
Supports *, lists, ranges, steps, JAN-DEC / SUN-SAT names and
@yearly @monthly @weekly @daily @midnight @hourly aliases.
Times are local time. When both day fields are restricted,
standard cron OR semantics apply (either may match).`;

function fail(message) {
  console.error(`cron-next: ${message}`);
  process.exit(1);
}

function main(argv) {
  const args = argv.slice(2);
  let expression = null;
  let count = 5;
  let from = new Date();
  let json = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-h' || arg === '--help') {
      console.log(HELP);
      return;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '-n' || arg === '--count') {
      const value = args[++i];
      if (value === undefined || !/^\d+$/.test(value) || Number(value) === 0) {
        fail('--count needs a positive integer');
      }
      count = Number(value);
    } else if (arg === '--from') {
      const value = args[++i];
      if (value === undefined) fail('--from needs an ISO date/time');
      from = new Date(value);
      if (Number.isNaN(from.getTime())) fail(`cannot parse --from "${value}"`);
    } else if (arg.startsWith('-') && arg !== '-') {
      fail(`unknown option "${arg}" (try --help)`);
    } else if (expression === null) {
      expression = arg;
    } else {
      fail(`unexpected extra argument "${arg}" — quote the whole expression`);
    }
  }
  if (expression === null) fail('missing cron expression (try --help)');

  let parsed;
  try {
    parsed = parseCron(expression);
  } catch (err) {
    fail(err.message);
  }
  const runs = nextRuns(parsed, from, count);
  if (runs.length === 0) fail('no fire time within 5 years — check the expression');

  if (json) {
    console.log(JSON.stringify({
      expression: parsed.expression,
      explanation: explain(parsed),
      from: from.toISOString(),
      next: runs.map((d) => d.toISOString()),
    }, null, 2));
    return;
  }
  console.log(`${parsed.expression}  —  ${explain(parsed)}`);
  console.log(`next ${runs.length} run${runs.length === 1 ? '' : 's'} after ${formatLocal(from)}:`);
  for (const run of runs) console.log(`  ${formatLocal(run)}`);
}

function formatLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())} ${days[date.getDay()]}`;
}

main(process.argv);
