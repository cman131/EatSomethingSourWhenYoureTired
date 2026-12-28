const { CLUB_TIMEZONE, getClubDayKey, getNextClubMidnight } = require('./clubDay');

describe('clubDay', () => {
  it('uses America/New_York as the club timezone', () => {
    expect(CLUB_TIMEZONE).toBe('America/New_York');
  });

  describe('getClubDayKey', () => {
    it('returns different keys just before and just after club midnight', () => {
      // 2026-03-01 is EST (UTC-5): club midnight is 05:00Z.
      const before = new Date('2026-03-02T04:59:59.000Z');
      const after = new Date('2026-03-02T05:00:00.000Z');

      expect(getClubDayKey(before)).toBe('2026-03-01');
      expect(getClubDayKey(after)).toBe('2026-03-02');
    });

    it('treats a UTC date that is already tomorrow as still today in the club zone', () => {
      const date = new Date('2026-06-16T02:00:00.000Z'); // 22:00 EDT on 06-15

      expect(date.getUTCDate()).toBe(16);
      expect(getClubDayKey(date)).toBe('2026-06-15');
    });

    it('returns a zero-padded YYYY-MM-DD key', () => {
      expect(getClubDayKey(new Date('2026-01-05T12:00:00.000Z'))).toBe('2026-01-05');
    });

    it('keeps one key per club day across the spring-forward transition', () => {
      // 2026-03-08: clocks jump 02:00 -> 03:00 EST->EDT. Club day is 23h long.
      expect(getClubDayKey(new Date('2026-03-08T04:59:59.000Z'))).toBe('2026-03-07');
      expect(getClubDayKey(new Date('2026-03-08T05:00:00.000Z'))).toBe('2026-03-08');
      expect(getClubDayKey(new Date('2026-03-09T03:59:59.000Z'))).toBe('2026-03-08');
      expect(getClubDayKey(new Date('2026-03-09T04:00:00.000Z'))).toBe('2026-03-09');
    });

    it('keeps one key per club day across the fall-back transition', () => {
      // 2026-11-01: clocks fall back 02:00 -> 01:00 EDT->EST. Club day is 25h long.
      expect(getClubDayKey(new Date('2026-11-01T03:59:59.000Z'))).toBe('2026-10-31');
      expect(getClubDayKey(new Date('2026-11-01T04:00:00.000Z'))).toBe('2026-11-01');
      expect(getClubDayKey(new Date('2026-11-02T04:59:59.000Z'))).toBe('2026-11-01');
      expect(getClubDayKey(new Date('2026-11-02T05:00:00.000Z'))).toBe('2026-11-02');
    });
  });

  describe('getNextClubMidnight', () => {
    it('returns the next club midnight in standard time', () => {
      const next = getNextClubMidnight(new Date('2026-03-01T15:00:00.000Z'));

      expect(next.toISOString()).toBe('2026-03-02T05:00:00.000Z');
    });

    it('returns the next club midnight in daylight time', () => {
      const next = getNextClubMidnight(new Date('2026-06-15T15:00:00.000Z'));

      expect(next.toISOString()).toBe('2026-06-16T04:00:00.000Z');
    });

    it('is strictly after its input, even when the input is exactly club midnight', () => {
      const midnight = new Date('2026-03-02T05:00:00.000Z');
      const next = getNextClubMidnight(midnight);

      expect(next.getTime()).toBeGreaterThan(midnight.getTime());
      expect(next.toISOString()).toBe('2026-03-03T05:00:00.000Z');
    });

    it('returns an instant whose key is exactly one day after the input key', () => {
      const inputs = [
        new Date('2026-01-31T23:59:59.000Z'),
        new Date('2026-02-28T12:00:00.000Z'),
        new Date('2026-12-31T12:00:00.000Z'),
        new Date('2026-03-08T12:00:00.000Z'),
        new Date('2026-11-01T12:00:00.000Z'),
      ];

      for (const input of inputs) {
        const next = getNextClubMidnight(input);
        const inputDay = new Date(`${getClubDayKey(input)}T00:00:00.000Z`);
        const nextDay = new Date(`${getClubDayKey(next)}T00:00:00.000Z`);

        expect(next.getTime()).toBeGreaterThan(input.getTime());
        expect(nextDay.getTime() - inputDay.getTime()).toBe(24 * 60 * 60 * 1000);
        // One millisecond earlier is still the input's club day.
        expect(getClubDayKey(new Date(next.getTime() - 1))).toBe(getClubDayKey(input));
      }
    });

    it('produces a 23-hour club day on spring-forward', () => {
      const start = new Date('2026-03-08T05:00:00.000Z'); // midnight EST
      const next = getNextClubMidnight(start);

      expect(next.toISOString()).toBe('2026-03-09T04:00:00.000Z'); // midnight EDT
      expect((next.getTime() - start.getTime()) / 3600000).toBe(23);
    });

    it('produces a 25-hour club day on fall-back', () => {
      const start = new Date('2026-11-01T04:00:00.000Z'); // midnight EDT
      const next = getNextClubMidnight(start);

      expect(next.toISOString()).toBe('2026-11-02T05:00:00.000Z'); // midnight EST
      expect((next.getTime() - start.getTime()) / 3600000).toBe(25);
    });
  });
});
