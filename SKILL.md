# cron-next

Explain a cron expression and preview its next fire times, locally and
offline. Use this whenever a schedule is being written, reviewed or
debugged: verify what an expression actually does before relying on it.

## Run

```bash
node bin/cron-next.js "<expression>" [-n N] [--from <ISO>] [--json]
```

- Quote the whole expression so the shell does not expand `*`.
- `-n` controls how many upcoming runs are listed (default 5).
- `--from` previews from a fixed moment (useful for tests and for
  "what happens over the holidays" checks).
- `--json` returns `{expression, explanation, from, next[]}` with ISO times.

## Reading the output

The first line restates the normalized expression and a plain-English
explanation. Watch for the day-field rule: when both day-of-month and
day-of-week are restricted, cron fires when **either** matches — the
explanation spells this out with "or".

## Errors

Invalid fields exit non-zero with a specific message (out of range,
invalid step, reversed range, unknown alias). A schedule that can never
fire (e.g. `0 0 30 2 *`) reports no fire time within 5 years.
