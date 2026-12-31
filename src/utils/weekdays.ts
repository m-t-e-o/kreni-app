const MONDAY_FIRST = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/**
 * Days as people say them: three or more in a row become a range.
 * `weekdays` counts from Sunday = 0, as `Date.getDay()` does.
 */
export function formatWeekdays(
  weekdays: number[],
  nameOf: (day: (typeof MONDAY_FIRST)[number]) => string
): string {
  const runs: number[][] = [];
  for (const day of weekdays.map((d) => (d + 6) % 7).sort((a, b) => a - b)) {
    const run = runs.at(-1);
    if (run && day === run[run.length - 1] + 1) run.push(day);
    else runs.push([day]);
  }
  return runs
    .flatMap((run) => {
      const names = run.map((day) => nameOf(MONDAY_FIRST[day]));
      return names.length > 2 ? [`${names[0]} – ${names[names.length - 1]}`] : names;
    })
    .join(', ');
}
