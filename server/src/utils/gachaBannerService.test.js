const mongoose = require('mongoose');
const GachaBanner = require('../models/GachaBanner');
const ShopItem = require('../models/ShopItem');
const { RARITIES } = require('./gachaConfig');
const { getCurrentBanner, getNextBanner, seedBanners } = require('./gachaBannerService');

const PREFIX = 'test-gacha-svc';

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await GachaBanner.init();
});

async function cleanUp() {
  await GachaBanner.deleteMany({ name: new RegExp(`^${PREFIX}`) });
  await ShopItem.deleteMany({ name: new RegExp(`^${PREFIX}`) });
}

afterAll(async () => {
  await cleanUp();
  await mongoose.connection.close();
});

beforeEach(cleanUp);

const day = n => new Date(Date.UTC(2090, 0, n));

function itemDefinition(suffix, rarity, overrides = {}) {
  return {
    name: `${PREFIX}-item-${suffix}`,
    description: `Test ${suffix}`,
    category: 'nameIcon',
    value: `value-${suffix}`,
    rarity,
    ...overrides,
  };
}

function bannerDefinition(suffix, startDay, endDay, items = [itemDefinition(`${suffix}-a`, 'common')]) {
  return { name: `${PREFIX}-${suffix}`, startsAt: day(startDay), endsAt: day(endDay), items };
}

describe('seedBanners', () => {
  test('creates the banner and its gacha items', async () => {
    await seedBanners([bannerDefinition('create', 1, 8, [
      itemDefinition('create-a', 'common'),
      itemDefinition('create-b', 'epic'),
    ])]);

    const banner = await GachaBanner.findOne({ name: `${PREFIX}-create` }).populate('items');
    expect(banner.items).toHaveLength(2);
    banner.items.forEach(item => {
      expect(item.acquisition).toBe('gacha');
      expect(item.isActive).toBe(true);
    });
    expect(banner.items.map(i => i.rarity).sort()).toEqual(['common', 'epic']);
  });

  test('seeding the same definitions twice is a no-op', async () => {
    const definitions = [bannerDefinition('twice', 1, 8, [
      itemDefinition('twice-a', 'common'),
      itemDefinition('twice-b', 'rare'),
    ])];

    await seedBanners(definitions);
    const firstBanner = await GachaBanner.findOne({ name: `${PREFIX}-twice` }).lean();
    const firstItems = await ShopItem.find({ name: new RegExp(`^${PREFIX}-item-twice`) }).sort({ name: 1 }).lean();

    await seedBanners(definitions);
    const secondBanner = await GachaBanner.findOne({ name: `${PREFIX}-twice` }).lean();
    const secondItems = await ShopItem.find({ name: new RegExp(`^${PREFIX}-item-twice`) }).sort({ name: 1 }).lean();

    expect(await GachaBanner.countDocuments({ name: `${PREFIX}-twice` })).toBe(1);
    expect(secondBanner._id).toEqual(firstBanner._id);
    expect(secondBanner.items).toEqual(firstBanner.items);
    expect(secondItems.map(i => i._id)).toEqual(firstItems.map(i => i._id));
  });

  test('reseeding updates the banner window and item fields in place', async () => {
    await seedBanners([bannerDefinition('update', 1, 8, [itemDefinition('update-a', 'common')])]);
    const original = await ShopItem.findOne({ name: `${PREFIX}-item-update-a` }).lean();

    await seedBanners([bannerDefinition('update', 2, 9, [
      itemDefinition('update-a', 'rare', { description: 'Changed' }),
    ])]);

    const banner = await GachaBanner.findOne({ name: `${PREFIX}-update` }).lean();
    const item = await ShopItem.findOne({ name: `${PREFIX}-item-update-a` }).lean();
    expect(banner.startsAt).toEqual(day(2));
    expect(banner.endsAt).toEqual(day(9));
    expect(item._id).toEqual(original._id);
    expect(item.rarity).toBe('rare');
    expect(item.description).toBe('Changed');
  });

  test('never deactivates an item that falls off the banner', async () => {
    await seedBanners([bannerDefinition('drop', 1, 8, [
      itemDefinition('drop-a', 'common'),
      itemDefinition('drop-b', 'common'),
    ])]);

    await seedBanners([bannerDefinition('drop', 1, 8, [itemDefinition('drop-a', 'common')])]);

    const dropped = await ShopItem.findOne({ name: `${PREFIX}-item-drop-b` }).lean();
    expect(dropped.isActive).toBe(true);
    const banner = await GachaBanner.findOne({ name: `${PREFIX}-drop` });
    expect(banner.items).toHaveLength(1);
  });

  test('leaves a shop item with the same name untouched', async () => {
    const shopItem = await ShopItem.create({
      name: `${PREFIX}-item-shared`,
      description: 'Shop version',
      category: 'nameIcon',
      cost: 100,
      value: 'shop-value',
    });

    await seedBanners([bannerDefinition('shared', 1, 8, [itemDefinition('shared', 'common')])]);

    const reloaded = await ShopItem.findById(shopItem._id).lean();
    expect(reloaded.acquisition).toBe('shop');
    expect(reloaded.description).toBe('Shop version');
    expect(await ShopItem.countDocuments({ name: `${PREFIX}-item-shared` })).toBe(2);
  });

  test('rejects banners whose windows overlap and writes nothing', async () => {
    await expect(seedBanners([
      bannerDefinition('overlap-a', 1, 10),
      bannerDefinition('overlap-b', 5, 15),
    ])).rejects.toThrow(/overlap/i);

    expect(await GachaBanner.countDocuments({ name: new RegExp(`^${PREFIX}-overlap`) })).toBe(0);
    expect(await ShopItem.countDocuments({ name: new RegExp(`^${PREFIX}-item-overlap`) })).toBe(0);
  });

  test('rejects a banner that overlaps one already stored', async () => {
    await seedBanners([bannerDefinition('stored', 1, 10)]);

    await expect(seedBanners([bannerDefinition('incoming', 5, 15)])).rejects.toThrow(/overlap/i);
    expect(await GachaBanner.countDocuments({ name: `${PREFIX}-incoming` })).toBe(0);
  });

  test('allows back-to-back banners where one ends at the instant the next starts', async () => {
    await expect(seedBanners([
      bannerDefinition('adjacent-a', 1, 8),
      bannerDefinition('adjacent-b', 8, 15),
    ])).resolves.toBeDefined();
  });

  test('does not count a banner as overlapping itself when it is reseeded', async () => {
    await seedBanners([bannerDefinition('self', 1, 10)]);

    await expect(seedBanners([bannerDefinition('self', 3, 12)])).resolves.toBeDefined();
  });

  test('ignores inactive stored banners when checking overlap', async () => {
    await GachaBanner.create({ name: `${PREFIX}-retired`, startsAt: day(1), endsAt: day(10), isActive: false });

    await expect(seedBanners([bannerDefinition('fresh', 5, 15)])).resolves.toBeDefined();
  });

  test('rejects an item with an unknown rarity before writing anything', async () => {
    await expect(seedBanners([bannerDefinition('badrarity', 1, 8, [
      itemDefinition('badrarity-a', 'common'),
      itemDefinition('badrarity-b', 'mythic'),
    ])])).rejects.toThrow(/rarity/i);

    expect(await GachaBanner.countDocuments({ name: `${PREFIX}-badrarity` })).toBe(0);
    expect(await ShopItem.countDocuments({ name: new RegExp(`^${PREFIX}-item-badrarity`) })).toBe(0);
  });

  test('rejects a banner that ends before it starts', async () => {
    await expect(seedBanners([bannerDefinition('backwards', 8, 1)])).rejects.toThrow(/endsAt/);
  });
});

describe('getCurrentBanner', () => {
  beforeEach(async () => {
    await seedBanners([bannerDefinition('current', 10, 20, [
      itemDefinition('current-epic', 'epic'),
      itemDefinition('current-common-b', 'common', { sortOrder: 2 }),
      itemDefinition('current-common-a', 'common', { sortOrder: 1 }),
      itemDefinition('current-rare', 'rare'),
    ])]);
  });

  test('resolves inside its window, including the start instant', async () => {
    const atStart = await getCurrentBanner(day(10));
    const midway = await getCurrentBanner(day(15));

    expect(atStart.name).toBe(`${PREFIX}-current`);
    expect(midway.name).toBe(`${PREFIX}-current`);
  });

  test('does not resolve before the start', async () => {
    expect(await getCurrentBanner(new Date(day(10).getTime() - 1))).toBeNull();
  });

  test('does not resolve at the end instant, matching item window semantics', async () => {
    expect(await getCurrentBanner(new Date(day(20).getTime() - 1))).not.toBeNull();
    expect(await getCurrentBanner(day(20))).toBeNull();
  });

  test('does not resolve an inactive banner', async () => {
    await GachaBanner.updateOne({ name: `${PREFIX}-current` }, { $set: { isActive: false } });

    expect(await getCurrentBanner(day(15))).toBeNull();
  });

  test('groups items by rarity in config order, ordered by sortOrder within a rarity', async () => {
    const banner = await getCurrentBanner(day(15));

    expect(banner.itemsByRarity.map(group => group.rarity)).toEqual(RARITIES);
    const byRarity = Object.fromEntries(banner.itemsByRarity.map(g => [g.rarity, g.items.map(i => i.name)]));
    expect(byRarity.common).toEqual([`${PREFIX}-item-current-common-a`, `${PREFIX}-item-current-common-b`]);
    expect(byRarity.rare).toEqual([`${PREFIX}-item-current-rare`]);
    expect(byRarity.epic).toEqual([`${PREFIX}-item-current-epic`]);
  });

  test('returns populated items plus the banner name and dates', async () => {
    const banner = await getCurrentBanner(day(15));

    expect(banner.startsAt).toEqual(day(10));
    expect(banner.endsAt).toEqual(day(20));
    expect(banner.itemsByRarity[0].items[0].value).toBeDefined();
  });

  test('includes every rarity group even when a rarity has no items', async () => {
    await GachaBanner.deleteMany({ name: `${PREFIX}-current` });
    await seedBanners([bannerDefinition('sparse', 10, 20, [itemDefinition('sparse-a', 'common')])]);

    const banner = await getCurrentBanner(day(15));

    expect(banner.itemsByRarity.map(g => g.rarity)).toEqual(RARITIES);
    expect(banner.itemsByRarity.find(g => g.rarity === 'epic').items).toEqual([]);
  });
});

describe('getNextBanner', () => {
  test('returns null when no banner is upcoming', async () => {
    expect(await getNextBanner(day(1))).toBeNull();
  });

  test('returns the earliest future banner when none is running', async () => {
    await seedBanners([
      bannerDefinition('next-late', 30, 40),
      bannerDefinition('next-early', 20, 25),
    ]);

    const next = await getNextBanner(day(5));

    expect(next.name).toBe(`${PREFIX}-next-early`);
    expect(next.startsAt).toEqual(day(20));
  });

  test('returns the banner after the running one while a banner is current', async () => {
    await seedBanners([
      bannerDefinition('running', 1, 10),
      bannerDefinition('after', 10, 20),
    ]);

    expect(await getCurrentBanner(day(5))).toMatchObject({ name: `${PREFIX}-running` });
    expect((await getNextBanner(day(5))).name).toBe(`${PREFIX}-after`);
  });

  test('does not treat a banner starting exactly now as upcoming', async () => {
    await seedBanners([bannerDefinition('now', 10, 20)]);

    expect(await getNextBanner(day(10))).toBeNull();
  });

  test('ignores inactive banners', async () => {
    await GachaBanner.create({ name: `${PREFIX}-off`, startsAt: day(20), endsAt: day(25), isActive: false });

    expect(await getNextBanner(day(5))).toBeNull();
  });
});
