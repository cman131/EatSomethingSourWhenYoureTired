const { isPurchasable, purchasableItemsFilter } = require('./shopService');

describe('isPurchasable', () => {
  const base = { isActive: true, availableFrom: null, availableUntil: null };

  test('shop item is purchasable', () => {
    expect(isPurchasable({ ...base, acquisition: 'shop' })).toBe(true);
  });

  test('legacy item without an acquisition field is purchasable', () => {
    expect(isPurchasable({ ...base })).toBe(true);
    expect(isPurchasable({ ...base, acquisition: null })).toBe(true);
  });

  test('earned item is not purchasable', () => {
    expect(isPurchasable({ ...base, acquisition: 'earned' })).toBe(false);
  });

  test('gacha item is not purchasable', () => {
    expect(isPurchasable({ ...base, acquisition: 'gacha' })).toBe(false);
  });

  test('an unknown future acquisition type is not purchasable', () => {
    expect(isPurchasable({ ...base, acquisition: 'raffle' })).toBe(false);
  });
});

describe('purchasableItemsFilter', () => {
  test('matches only shop items, including legacy rows with no acquisition field', () => {
    const filter = purchasableItemsFilter();

    expect(filter.acquisition).toEqual({ $in: ['shop', null] });
  });
});
