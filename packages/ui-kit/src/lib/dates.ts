/** A date input's value, YYYY-MM-DD, in local time. Such values compare in date order as text. */
export function dateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Tomorrow as a date input's value, the earliest day a "from tomorrow" field allows. */
export function tomorrowInputValue(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return dateInputValue(date);
}

/** The last second of a date input's day, in local time, so the whole day is included. */
export function endOfDay(value: string): Date {
  const [year = 0, month = 1, day = 1] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59);
}

/** A day as people read it, such as "Oct 1, 2026", in the reader's own locale. */
export function formatDay(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
