const mongoose = require('mongoose');
const GachaBanner = require('./GachaBanner');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await GachaBanner.init();
});

afterAll(async () => {
  await GachaBanner.deleteMany({ name: /^test-gacha-model/ });
  await mongoose.connection.close();
});

beforeEach(async () => {
  await GachaBanner.deleteMany({ name: /^test-gacha-model/ });
});

describe('GachaBanner model', () => {
  const startsAt = new Date('2090-01-01T00:00:00Z');
  const endsAt = new Date('2090-01-08T00:00:00Z');

  test('accepts a banner whose end is after its start and defaults to active', async () => {
    const banner = await GachaBanner.create({ name: 'test-gacha-model-valid', startsAt, endsAt });

    expect(banner.isActive).toBe(true);
    expect(banner.items).toHaveLength(0);
  });

  test('rejects a banner that ends before it starts', async () => {
    const banner = new GachaBanner({ name: 'test-gacha-model-backwards', startsAt: endsAt, endsAt: startsAt });

    await expect(banner.validate()).rejects.toThrow(/endsAt/);
  });

  test('rejects a banner that ends at the instant it starts', async () => {
    const banner = new GachaBanner({ name: 'test-gacha-model-zero', startsAt, endsAt: startsAt });

    await expect(banner.validate()).rejects.toThrow(/endsAt/);
  });

  test('requires a name and both dates', async () => {
    await expect(new GachaBanner({}).validate()).rejects.toThrow();
  });

  test('rejects a second banner with the same name', async () => {
    await GachaBanner.create({ name: 'test-gacha-model-dupe', startsAt, endsAt });

    await expect(
      GachaBanner.create({ name: 'test-gacha-model-dupe', startsAt, endsAt })
    ).rejects.toThrow(/duplicate key/i);
  });
});
