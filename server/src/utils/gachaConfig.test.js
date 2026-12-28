const {
  RARITIES,
  RARITY_ODDS,
  PAID_PULL_COST,
  DUPLICATE_TICKETS_BY_RARITY,
  TICKET_REDEMPTION_COST_BY_RARITY,
  getPublicGachaConfig,
} = require('./gachaConfig');

describe('gachaConfig', () => {
  test('odds cover every rarity and sum to 1 within floating-point tolerance', () => {
    expect(Object.keys(RARITY_ODDS).sort()).toEqual([...RARITIES].sort());
    const total = RARITIES.reduce((sum, rarity) => sum + RARITY_ODDS[rarity], 0);
    expect(total).toBeCloseTo(1, 10);
  });

  test('every odds value is a probability greater than 0 and at most 1', () => {
    for (const rarity of RARITIES) {
      expect(RARITY_ODDS[rarity]).toBeGreaterThan(0);
      expect(RARITY_ODDS[rarity]).toBeLessThanOrEqual(1);
    }
  });

  test('every rarity has a duplicate-ticket amount and a redemption cost', () => {
    expect(Object.keys(DUPLICATE_TICKETS_BY_RARITY).sort()).toEqual([...RARITIES].sort());
    expect(Object.keys(TICKET_REDEMPTION_COST_BY_RARITY).sort()).toEqual([...RARITIES].sort());
  });

  test('every cost and ticket amount is a positive integer', () => {
    const values = [
      PAID_PULL_COST,
      ...RARITIES.map((r) => DUPLICATE_TICKETS_BY_RARITY[r]),
      ...RARITIES.map((r) => TICKET_REDEMPTION_COST_BY_RARITY[r]),
    ];
    for (const value of values) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });

  test('configuration objects are frozen so they cannot drift at runtime', () => {
    expect(Object.isFrozen(RARITIES)).toBe(true);
    expect(Object.isFrozen(RARITY_ODDS)).toBe(true);
    expect(Object.isFrozen(DUPLICATE_TICKETS_BY_RARITY)).toBe(true);
    expect(Object.isFrozen(TICKET_REDEMPTION_COST_BY_RARITY)).toBe(true);
  });

  describe('getPublicGachaConfig', () => {
    test('exposes exactly the display-safe fields', () => {
      expect(Object.keys(getPublicGachaConfig()).sort()).toEqual([
        'duplicateTicketsByRarity',
        'odds',
        'paidPullCost',
        'rarities',
        'ticketRedemptionCostByRarity',
      ]);
    });

    test('mirrors the values the roll logic uses', () => {
      const config = getPublicGachaConfig();
      expect(config.rarities).toEqual(RARITIES);
      expect(config.odds).toEqual(RARITY_ODDS);
      expect(config.paidPullCost).toBe(PAID_PULL_COST);
      expect(config.duplicateTicketsByRarity).toEqual(DUPLICATE_TICKETS_BY_RARITY);
      expect(config.ticketRedemptionCostByRarity).toEqual(TICKET_REDEMPTION_COST_BY_RARITY);
    });

    test('returns copies so callers cannot mutate the source config', () => {
      const config = getPublicGachaConfig();
      config.odds.common = 0;
      config.rarities.push('legendary');
      expect(RARITY_ODDS.common).not.toBe(0);
      expect(RARITIES).not.toContain('legendary');
    });
  });
});
