const DAY = 86_400_000;
const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "Today", "Yesterday" (`today`/`yesterday` already translated) or the date in the app's language. */
export function dayLabel(time: number, locale: string, today: string, yesterday: string): string {
  const day = startOfDay(time);
  const now = startOfDay(Date.now());
  if (day === now) {
    return today;
  }
  return day === now - DAY
    ? yesterday
    : new Date(time).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);
export const clock = (time: number, locale: string) => new Date(time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

/** 0:07 · 1:42 · 1:02:13 */
export function elapsed(millis: number): string {
  const total = Math.max(0, Math.floor(millis / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
