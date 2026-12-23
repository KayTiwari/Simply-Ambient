import {
  MIN_HZ,
  MAX_HZ,
  clampHz,
  comfortableCarrier,
  splitBeatCarrier,
  btoaFallback,
  atobFallback,
  nextStreakCount,
  visibleStreak,
  octaveNote,
} from '../lib/binauralMath';

describe('splitBeatCarrier', () => {
  // Regression: a drifting split (round(carrier +/- beat/2)) fed the
  // controlled sliders a value the user did not set on odd beats, looping
  // state updates until the app white-screened. Both derived values must
  // reproduce the inputs exactly for every reachable slider position.
  test('round-trips carrier and beat for every slider position', () => {
    for (let beat = 0; beat <= 40; beat++) {
      for (let carrier = 70; carrier <= 480; carrier++) {
        const [l, r] = splitBeatCarrier(beat, carrier);
        expect(r - l).toBe(beat);
        expect(Math.round((l + r) / 2)).toBe(carrier);
      }
    }
  });
  test('clamps to the safe range and tolerates bad input', () => {
    expect(splitBeatCarrier(40, MIN_HZ)[0]).toBe(MIN_HZ);
    expect(splitBeatCarrier(40, MAX_HZ)[1]).toBe(MAX_HZ);
    expect(splitBeatCarrier(NaN, NaN)).toEqual([200, 200]);
    expect(splitBeatCarrier(-5, 200)).toEqual([200, 200]);
  });
});

describe('clampHz', () => {
  test('rounds to integer', () => {
    expect(clampHz(200.7)).toBe(201);
    expect(clampHz(199.3)).toBe(199);
  });
  test('clamps below MIN_HZ', () => {
    expect(clampHz(0)).toBe(MIN_HZ);
    expect(clampHz(-100)).toBe(MIN_HZ);
  });
  test('clamps above MAX_HZ', () => {
    expect(clampHz(9999)).toBe(MAX_HZ);
    expect(clampHz(MAX_HZ + 1)).toBe(MAX_HZ);
  });
  test('passes through valid values', () => {
    expect(clampHz(200)).toBe(200);
    expect(clampHz(MIN_HZ)).toBe(MIN_HZ);
    expect(clampHz(MAX_HZ)).toBe(MAX_HZ);
  });
  test('falls back to MIN_HZ on non-finite input', () => {
    expect(clampHz(NaN)).toBe(MIN_HZ);
    expect(clampHz(Infinity)).toBe(MIN_HZ);
    expect(clampHz(-Infinity)).toBe(MIN_HZ);
  });
});

describe('comfortableCarrier', () => {
  test('Solfeggio frequencies octave-shift into safe range', () => {
    // All should land between 120 and 280 Hz inclusive
    [396, 417, 432, 528, 639, 741, 852, 963].forEach(hz => {
      const c = comfortableCarrier(hz);
      expect(c).toBeGreaterThanOrEqual(120);
      expect(c).toBeLessThanOrEqual(280);
    });
  });
  test('preserves octave relationship', () => {
    // 528 is C5, comfortableCarrier(528) should be C4 (264) or similar
    expect(comfortableCarrier(528)).toBe(264);
    expect(comfortableCarrier(963)).toBeCloseTo(240.75, 2);
    expect(comfortableCarrier(396)).toBe(198);
  });
  test('raises low frequencies into the comfortable range', () => {
    expect(comfortableCarrier(60)).toBeGreaterThanOrEqual(120);
    expect(comfortableCarrier(60)).toBeLessThanOrEqual(280);
  });
  test('passes through values already in range', () => {
    expect(comfortableCarrier(200)).toBe(200);
    expect(comfortableCarrier(150)).toBe(150);
  });
  test('falls back to a default carrier on invalid input', () => {
    expect(comfortableCarrier(0)).toBe(200);
    expect(comfortableCarrier(-1)).toBe(200);
    expect(comfortableCarrier(NaN)).toBe(200);
  });
});

describe('btoaFallback / atobFallback', () => {
  test('round-trip ASCII strings', () => {
    const cases = ['hello world', '', 'a', 'ab', 'abc', 'someone@example.com', 'Simply Ambient'];
    for (const s of cases) {
      expect(atobFallback(btoaFallback(s))).toBe(s);
    }
  });
  test('matches known Base64 fixtures', () => {
    expect(btoaFallback('Man')).toBe('TWFu');
    expect(btoaFallback('M')).toBe('TQ==');
    expect(btoaFallback('Ma')).toBe('TWE=');
    expect(atobFallback('TWFu')).toBe('Man');
    expect(atobFallback('c29tZW9uZUBleGFtcGxlLmNvbQ==')).toBe('someone@example.com');
  });
});

describe('streak math', () => {
  const today = '2026-05-07';
  const yesterday = '2026-05-06';
  const longAgo = '2026-04-01';

  test('first activity ever starts a streak of 1', () => {
    expect(nextStreakCount({ lastDate: '', count: 0, today, yesterday })).toEqual({
      lastDate: today, count: 1,
    });
  });
  test('second activity same day is a no-op', () => {
    expect(nextStreakCount({ lastDate: today, count: 5, today, yesterday })).toEqual({
      lastDate: today, count: 5,
    });
  });
  test('activity on consecutive days increments', () => {
    expect(nextStreakCount({ lastDate: yesterday, count: 5, today, yesterday })).toEqual({
      lastDate: today, count: 6,
    });
  });
  test('gap of more than one day resets to 1', () => {
    expect(nextStreakCount({ lastDate: longAgo, count: 5, today, yesterday })).toEqual({
      lastDate: today, count: 1,
    });
  });

  test('visible streak shows count when last activity was today', () => {
    expect(visibleStreak({ lastDate: today, count: 7, today, yesterday })).toBe(7);
  });
  test('visible streak shows count when last activity was yesterday', () => {
    expect(visibleStreak({ lastDate: yesterday, count: 7, today, yesterday })).toBe(7);
  });
  test('visible streak is 0 when last activity was older than yesterday', () => {
    expect(visibleStreak({ lastDate: longAgo, count: 7, today, yesterday })).toBe(0);
  });
});

describe('octaveNote', () => {
  test('names the pitch that plays and how far it moved', () => {
    expect(octaveNote(528, 264)).toBe('Plays near 264 Hz, one octave below 528');
    expect(octaveNote(963, 241)).toBe('Plays near 241 Hz, two octaves below 963');
    expect(octaveNote(111, 222)).toBe('Plays near 222 Hz, one octave above 111');
  });

  test('stays quiet when the named pitch is what plays', () => {
    expect(octaveNote(136, 136)).toBeNull();
    // Dialed by hand, 432 really plays 432.
    expect(octaveNote(432, 432)).toBeNull();
  });

  test('agrees with the carrier the app picks for every traditional pitch', () => {
    for (const hz of [111, 174, 256, 285, 396, 417, 432, 444, 528, 639, 741, 852, 963]) {
      const carrier = comfortableCarrier(hz);
      const note = octaveNote(hz, Math.round(carrier));
      if (carrier === hz) expect(note).toBeNull();
      else expect(note).toContain(`Hz, ${hz / carrier === 4 ? 'two octaves' : 'one octave'}`);
    }
  });

  test('ignores nonsense input', () => {
    expect(octaveNote(0, 200)).toBeNull();
    expect(octaveNote(528, 0)).toBeNull();
  });
});
