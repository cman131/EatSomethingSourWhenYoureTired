const {
  PET_SPECIES,
  PET_FEED_COST,
  PET_MEDICINE_COST,
  HUNGRY_AFTER_MS,
  SAD_AFTER_MS,
  ILL_AFTER_MS,
  PET_STATS,
  DAILY_TRAINING_PROGRESS,
  WEEKLY_STAT_GAIN,
  MAX_PETS_PER_MEMBER,
  PET_NAME_MAX_LENGTH,
  getPublicPetConfig,
} = require('./petConfig');

const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

describe('petConfig', () => {
  test('condition thresholds are strictly increasing (hungry < sad < ill)', () => {
    expect(HUNGRY_AFTER_MS).toBeGreaterThan(0);
    expect(SAD_AFTER_MS).toBeGreaterThan(HUNGRY_AFTER_MS);
    expect(ILL_AFTER_MS).toBeGreaterThan(SAD_AFTER_MS);
  });

  test('prices and costs are positive integers', () => {
    expect(isPositiveInteger(PET_FEED_COST)).toBe(true);
    expect(isPositiveInteger(PET_MEDICINE_COST)).toBe(true);
    for (const species of PET_SPECIES) {
      expect(isPositiveInteger(species.price)).toBe(true);
    }
  });

  test('species ids are unique, non-empty and each has a display name', () => {
    expect(PET_SPECIES.length).toBeGreaterThan(0);
    const ids = PET_SPECIES.map((species) => species.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const species of PET_SPECIES) {
      expect(species.id).toBeTruthy();
      expect(species.name).toBeTruthy();
    }
  });

  test('every stat has a unique id and a label', () => {
    expect(PET_STATS.length).toBeGreaterThan(0);
    const ids = PET_STATS.map((stat) => stat.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const stat of PET_STATS) {
      expect(stat.id).toBeTruthy();
      expect(stat.label).toBeTruthy();
    }
  });

  test('training and naming limits are positive integers', () => {
    expect(isPositiveInteger(DAILY_TRAINING_PROGRESS)).toBe(true);
    expect(isPositiveInteger(WEEKLY_STAT_GAIN)).toBe(true);
    expect(isPositiveInteger(PET_NAME_MAX_LENGTH)).toBe(true);
  });

  test('pet cap is either null (no cap) or a positive integer', () => {
    expect(MAX_PETS_PER_MEMBER === null || isPositiveInteger(MAX_PETS_PER_MEMBER)).toBe(true);
  });

  test('exported constants are frozen so callers cannot mutate them', () => {
    expect(Object.isFrozen(PET_SPECIES)).toBe(true);
    expect(Object.isFrozen(PET_SPECIES[0])).toBe(true);
    expect(Object.isFrozen(PET_STATS)).toBe(true);
    expect(Object.isFrozen(PET_STATS[0])).toBe(true);
  });

  describe('getPublicPetConfig', () => {
    test('mirrors the values the server uses', () => {
      const config = getPublicPetConfig();
      expect(config.species).toEqual(PET_SPECIES);
      expect(config.feedCost).toBe(PET_FEED_COST);
      expect(config.medicineCost).toBe(PET_MEDICINE_COST);
      expect(config.hungryAfterMs).toBe(HUNGRY_AFTER_MS);
      expect(config.sadAfterMs).toBe(SAD_AFTER_MS);
      expect(config.illAfterMs).toBe(ILL_AFTER_MS);
      expect(config.stats).toEqual(PET_STATS);
      expect(config.maxPetsPerMember).toBe(MAX_PETS_PER_MEMBER);
      expect(config.nameMaxLength).toBe(PET_NAME_MAX_LENGTH);
    });

    test('returns copies so callers cannot mutate the source config', () => {
      const config = getPublicPetConfig();
      config.species.push({ id: 'dragon', name: 'Dragon', price: 1 });
      config.species[0].price = 1;
      config.stats.pop();
      expect(PET_SPECIES.map((species) => species.id)).not.toContain('dragon');
      expect(PET_SPECIES[0].price).not.toBe(1);
      expect(getPublicPetConfig().stats).toEqual(PET_STATS);
    });
  });
});
