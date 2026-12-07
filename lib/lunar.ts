export const SYNODIC_MONTH_DAYS = 29.5305882;

// Half a day either side of the event. The phase is sampled once per local
// day, so a window exactly one day wide lands "today" on one day, where a
// wider one repeated it on two.
const TODAY_WINDOW_DAYS = 0.5;

export function lunarCountdownLabel(phase: number): string {
  if (!Number.isFinite(phase)) return 'Moon timing unavailable';
  const normalized = ((phase % 1) + 1) % 1;
  const daysFromNew = Math.min(normalized, 1 - normalized) * SYNODIC_MONTH_DAYS;
  const daysFromFull = Math.abs(normalized - 0.5) * SYNODIC_MONTH_DAYS;

  if (daysFromNew <= TODAY_WINDOW_DAYS) return 'New Moon today';
  if (daysFromFull <= TODAY_WINDOW_DAYS) return 'Full Moon today';

  const waxing = normalized < 0.5;
  const exactDays = waxing
    ? (0.5 - normalized) * SYNODIC_MONTH_DAYS
    : (1 - normalized) * SYNODIC_MONTH_DAYS;
  // Rounded to the nearest day so the count steps 3, 2, 1, today. Rounding
  // up used to jump from "2 days" straight to "today".
  const days = Math.max(1, Math.round(exactDays));
  const target = waxing ? 'Full Moon' : 'New Moon';
  return `${days} ${days === 1 ? 'day' : 'days'} until ${target}`;
}
