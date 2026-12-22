/**
 * Formatting shared by every frontend. Free of React and the DOM, so worker code can import it
 * through `@armada/ui-kit/format`.
 */

export const SECONDS_PER_MINUTE = 60;
export const SECONDS_PER_HOUR = 3600;

/** "22 s", "4 m 05 s" or "3 h 42 m", the precision a person plans with. */
export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const hours = Math.floor(whole / SECONDS_PER_HOUR);
  const minutes = Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = whole % SECONDS_PER_MINUTE;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} m`;
  if (minutes > 0) return `${minutes} m ${String(rest).padStart(2, '0')} s`;
  return `${rest} s`;
}
