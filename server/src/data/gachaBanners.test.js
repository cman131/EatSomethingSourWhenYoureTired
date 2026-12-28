const mongoose = require('mongoose');
const GachaBanner = require('../models/GachaBanner');
const ShopItem = require('../models/ShopItem');
const { GACHA_BANNERS } = require('./gachaBanners');
const { FLAIR_CATEGORIES } = require('./flairCategories');
const { RARITIES } = require('../utils/gachaConfig');
const { seedBanners } = require('../utils/gachaBannerService');

const PLACEHOLDER_MARKER = 'PLACEHOLDER';

const itemsOf = banner => banner.items ?? [];
const allItems = () => GACHA_BANNERS.flatMap(itemsOf);
const bannerNames = () => GACHA_BANNERS.map(banner => banner.name);
const itemNames = () => allItems().map(item => item.name);

describe('GACHA_BANNERS definitions', () => {
  test('defines at least one banner', () => {
    expect(GACHA_BANNERS.length).toBeGreaterThan(0);
  });

  test('every banner has a name and a window that opens before it closes', () => {
    for (const banner of GACHA_BANNERS) {
      expect(typeof banner.name).toBe('string');
      expect(banner.name).toBe(banner.name.trim());
      expect(banner.name.length).toBeGreaterThan(0);
      expect(banner.startsAt).toBeInstanceOf(Date);
      expect(banner.endsAt).toBeInstanceOf(Date);
      expect(Number.isNaN(banner.startsAt.getTime())).toBe(false);
      expect(Number.isNaN(banner.endsAt.getTime())).toBe(false);
      expect(banner.startsAt.getTime()).toBeLessThan(banner.endsAt.getTime());
    }
  });

  test('banner names are unique (the seed matches banners on name)', () => {
    expect(new Set(bannerNames()).size).toBe(bannerNames().length);
  });

  test('item names are unique across every banner (the seed matches gacha items on name)', () => {
    expect(new Set(itemNames()).size).toBe(itemNames().length);
  });

  test('every item has the required fields with a known category and rarity', () => {
    for (const item of allItems()) {
      expect(typeof item.name).toBe('string');
      expect(item.name).toBe(item.name.trim());
      expect(item.name.length).toBeGreaterThan(0);
      expect(typeof item.description).toBe('string');
      expect(item.description.length).toBeGreaterThan(0);
      expect(FLAIR_CATEGORIES).toContain(item.category);
      expect(RARITIES).toContain(item.rarity);
      expect(typeof item.value).toBe('string');
      expect(item.value).toBe(item.value.trim());
      expect(item.value.length).toBeGreaterThan(0);
    }
  });

  test('flair values are unique within each category, since equipping stores the value', () => {
    for (const category of FLAIR_CATEGORIES) {
      const values = allItems().filter(item => item.category === category).map(item => item.value);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  test('every banner offers every rarity, so no odds bucket rolls on an empty pool', () => {
    for (const banner of GACHA_BANNERS) {
      const rarities = new Set(itemsOf(banner).map(item => item.rarity));
      expect([...rarities].sort()).toEqual([...RARITIES].sort());
    }
  });

  test('active banner windows do not overlap, so only one banner runs at a time', () => {
    const active = GACHA_BANNERS.filter(banner => banner.isActive ?? true);
    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const overlaps = active[i].startsAt < active[j].endsAt && active[j].startsAt < active[i].endsAt;
        expect(overlaps).toBe(false);
      }
    }
  });

  test('a banner built from placeholder content is never live', () => {
    for (const banner of GACHA_BANNERS) {
      const isPlaceholder = banner.name.includes(PLACEHOLDER_MARKER)
        || itemsOf(banner).some(item => item.name.includes(PLACEHOLDER_MARKER));
      if (isPlaceholder) {
        expect(banner.isActive).toBe(false);
      }
    }
  });
});

describe('seeding GACHA_BANNERS', () => {
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
    await GachaBanner.init();
  });

  async function cleanUp() {
    await GachaBanner.deleteMany({ name: { $in: bannerNames() } });
    await ShopItem.deleteMany({ name: { $in: itemNames() }, acquisition: 'gacha' });
  }

  beforeEach(cleanUp);

  afterAll(async () => {
    await cleanUp();
    await mongoose.connection.close();
  });

  async function snapshot() {
    const banners = await GachaBanner.find({ name: { $in: bannerNames() } }).sort({ name: 1 }).lean();
    const items = await ShopItem.find({ name: { $in: itemNames() }, acquisition: 'gacha' })
      .sort({ name: 1 })
      .lean();
    return { banners, items };
  }

  test('seeds cleanly: every banner and every gacha item is created', async () => {
    await seedBanners(GACHA_BANNERS);

    const { banners, items } = await snapshot();
    expect(banners).toHaveLength(GACHA_BANNERS.length);
    expect(items).toHaveLength(allItems().length);
    items.forEach(item => {
      expect(item.acquisition).toBe('gacha');
      expect(item.cost).toBe(0);
    });
  });

  test('a second seed changes nothing', async () => {
    await seedBanners(GACHA_BANNERS);
    const first = await snapshot();

    await seedBanners(GACHA_BANNERS);
    const second = await snapshot();

    expect(second.banners.map(b => b._id)).toEqual(first.banners.map(b => b._id));
    expect(second.items.map(i => i._id)).toEqual(first.items.map(i => i._id));
    expect(second.banners.map(b => b.items)).toEqual(first.banners.map(b => b.items));
    expect(second.items.map(({ updatedAt, ...rest }) => rest)).toEqual(
      first.items.map(({ updatedAt, ...rest }) => rest)
    );
  });
});
