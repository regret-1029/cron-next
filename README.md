# cron-next

Zero-dependency Node CLI that explains a cron expression in plain English
and previews its next fire times — so you can sanity-check a schedule
before you ship it, without opening a website.

## Usage

```bash
node bin/cron-next.js "51 9 * * *"
# 51 9 * * *  —  at 09:51
# next 5 runs after 2026-12-17 09:50 Thu:
#   2026-12-17 09:51 Thu
#   2026-12-18 09:51 Fri
#   ...

node bin/cron-next.js "*/15 9-17 * * MON-FRI" -n 10
node bin/cron-next.js "@weekly" --from 2026-12-17T09:51:00
node bin/cron-next.js "0 0 29 2 *" --json
```

Options: `-n/--count N` (default 5), `--from <ISO>` (default: now),
`--json`, `-h/--help`.

## What it supports

- 5 fields: `minute hour day-of-month month day-of-week`
- `*`, lists (`1,15`), ranges (`9-17`), steps (`*/15`, `9-17/2`, `5/20`)
- Month names `JAN`–`DEC`, weekday names `SUN`–`SAT` (0 and 7 both Sunday)
- Aliases `@yearly` `@annually` `@monthly` `@weekly` `@daily` `@midnight` `@hourly`
- Standard cron day semantics: when both day-of-month and day-of-week are
  restricted, a day matches if **either** matches (`0 0 13 * FRI` fires on
  the 13th *and* on Fridays)
- Clear errors for out-of-range values, bad steps, reversed ranges and
  wrong field counts; impossible schedules (e.g. Feb 30) report no fire
  time within 5 years instead of hanging

Times are local time. Next-fire search skips whole months/days/hours, so
even leap-day-only schedules resolve instantly.

## As a library

```js
const { parseCron, nextRuns, explain, matches } = require('./lib/cron');
const parsed = parseCron('51 9 * * *');
explain(parsed);                       // "at 09:51"
nextRuns(parsed, new Date(), 5);       // [Date, ...]
matches(parsed, new Date());           // boolean
```

## Tests

```bash
node --test   # 10 tests, no dependencies
```

MIT licensed.
