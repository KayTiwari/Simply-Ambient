import { SYNODIC_MONTH_DAYS, lunarCountdownLabel } from '../lib/lunar';

describe('lunar countdown labels', () => {
  test('marks the New Moon date', () => {
    expect(lunarCountdownLabel(0)).toBe('New Moon today');
    expect(lunarCountdownLabel(1)).toBe('New Moon today');
  });

  test('counts waxing phases toward the Full Moon', () => {
    const threeDaysBeforeFull = 0.5 - 3 / SYNODIC_MONTH_DAYS;
    expect(lunarCountdownLabel(threeDaysBeforeFull)).toBe('3 days until Full Moon');
  });

  test('marks the Full Moon date on either side of the phase boundary', () => {
    expect(lunarCountdownLabel(0.5)).toBe('Full Moon today');
    expect(lunarCountdownLabel(0.5 + 0.25 / SYNODIC_MONTH_DAYS)).toBe('Full Moon today');
  });

  test('counts waning phases toward the New Moon', () => {
    const oneDayBeforeNew = 1 - 1 / SYNODIC_MONTH_DAYS;
    expect(lunarCountdownLabel(oneDayBeforeNew)).toBe('1 day until New Moon');
  });

  test('steps down one day at a time and lands on each event once', () => {
    // The app samples the phase once per local day. Walk two years of days
    // and check the labels never skip "1 day" or repeat "today".
    const labels: string[] = [];
    for (let day = 0; day < 730; day++) {
      labels.push(lunarCountdownLabel((0.137 + day / SYNODIC_MONTH_DAYS) % 1));
    }
    for (let i = 1; i < labels.length; i++) {
      const today = labels[i];
      const yesterday = labels[i - 1];
      if (today.endsWith('today')) {
        expect(yesterday).toMatch(/^1 day until/);
      }
      if (yesterday.endsWith('today')) {
        expect(today.endsWith('today')).toBe(false);
      }
    }
  });

  test('does not present invalid phase data as a lunar event', () => {
    expect(lunarCountdownLabel(Number.NaN)).toBe('Moon timing unavailable');
  });
});
