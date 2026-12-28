const mongoose = require('mongoose');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const { RARITIES, RARITY_ODDS, DUPLICATE_TICKETS_BY_RARITY } = require('./gachaConfig');
const { validateLoadoutSlots } = require('./flairLoadoutService');
const { rollPull, grantPullResult, grantItemOrTickets } = require('./gachaService');

const PREFIX = 'test-gacha-roll';

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
});

async function cleanUp() {
  await User.deleteMany({ displayName: new RegExp(`^${PREFIX}`) });
  await ShopItem.deleteMany({ name: new RegExp(`^${PREFIX}`) });
}

afterAll(async () => {
  await cleanUp();
  await mongoose.connection.close();
});

beforeEach(cleanUp);

// Deterministic generator (mulberry32) so distribution checks are reproducible.
function seededRng(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sequenceRng = values => {
  let index = 0;
  return () => values[index++];
};

// The shape getCurrentBanner returns: items grouped by rarity in config order.
function plainBanner(itemsByRarity) {
  return {
    _id: new mongoose.Types.ObjectId(),
    name: `${PREFIX}-banner`,
    itemsByRarity: RARITIES.map(rarity => ({ rarity, items: itemsByRarity[rarity] || [] })),
  };
}

const plainItem = (id, rarity) => ({ _id: id, name: `${PREFIX}-${id}`, rarity });

async function createItem(suffix, rarity) {
  return ShopItem.create({
    name: `${PREFIX}-item-${suffix}`,
    description: `Test ${suffix}`,
    category: 'nameIcon',
    value: `value-${suffix}`,
    cost: 0,
    acquisition: 'gacha',
    rarity,
  });
}

async function createPlayer(suffix, overrides = {}) {
  return User.create({
    displayName: `${PREFIX}-${suffix}`,
    email: `${PREFIX}-${suffix}@example.com`,
    password: 'password123',
    clubAffiliation: 'Charleston',
    ...overrides,
  });
}

const bannerDoc = () => ({ _id: new mongoose.Types.ObjectId(), name: `${PREFIX}-banner` });

describe('rollPull', () => {
  const commonA = plainItem('common-a', 'common');
  const commonB = plainItem('common-b', 'common');
  const rare = plainItem('rare-a', 'rare');
  const epic = plainItem('epic-a', 'epic');
  const banner = plainBanner({ common: [commonA, commonB], rare: [rare], epic: [epic] });

  test('maps each rarity band of the odds to an item of that rarity', () => {
    const { common, rare: rareOdds } = RARITY_ODDS;

    expect(rollPull(banner, sequenceRng([0, 0])).rarity).toBe('common');
    expect(rollPull(banner, sequenceRng([common - 0.001, 0])).rarity).toBe('common');
    expect(rollPull(banner, sequenceRng([common + 0.001, 0])).rarity).toBe('rare');
    expect(rollPull(banner, sequenceRng([common + rareOdds - 0.001, 0])).rarity).toBe('rare');
    expect(rollPull(banner, sequenceRng([common + rareOdds + 0.001, 0])).rarity).toBe('epic');
    expect(rollPull(banner, sequenceRng([0.999999, 0])).rarity).toBe('epic');
  });

  test('picks uniformly among the items of the chosen rarity', () => {
    expect(rollPull(banner, sequenceRng([0, 0])).item).toBe(commonA);
    expect(rollPull(banner, sequenceRng([0, 0.49])).item).toBe(commonA);
    expect(rollPull(banner, sequenceRng([0, 0.51])).item).toBe(commonB);
    expect(rollPull(banner, sequenceRng([0, 0.999999])).item).toBe(commonB);
  });

  test('rarity odds hold over many seeded rolls', () => {
    const rolls = 20000;
    const rng = seededRng(12345);
    const counts = { common: 0, rare: 0, epic: 0 };

    for (let i = 0; i < rolls; i += 1) {
      counts[rollPull(banner, rng).rarity] += 1;
    }

    for (const rarity of RARITIES) {
      expect(counts[rarity] / rolls).toBeCloseTo(RARITY_ODDS[rarity], 1);
      expect(Math.abs(counts[rarity] / rolls - RARITY_ODDS[rarity])).toBeLessThan(0.015);
    }
  });

  test('rerolls proportionally among remaining rarities when a rarity has no items', () => {
    const noEpic = plainBanner({ common: [commonA], rare: [rare] });
    const total = RARITY_ODDS.common + RARITY_ODDS.rare;

    expect(rollPull(noEpic, sequenceRng([0.001, 0])).rarity).toBe('common');
    expect(rollPull(noEpic, sequenceRng([RARITY_ODDS.common / total - 0.001, 0])).rarity).toBe('common');
    expect(rollPull(noEpic, sequenceRng([RARITY_ODDS.common / total + 0.001, 0])).rarity).toBe('rare');
    expect(rollPull(noEpic, sequenceRng([0.999999, 0])).rarity).toBe('rare');
  });

  test('never returns a rarity with no items over many rolls', () => {
    const onlyEpic = plainBanner({ epic: [epic] });
    const rng = seededRng(7);

    for (let i = 0; i < 200; i += 1) {
      expect(rollPull(onlyEpic, rng).item).toBe(epic);
    }
  });

  test('throws when the banner has no items at all', () => {
    expect(() => rollPull(plainBanner({}), seededRng(1))).toThrow(/no items/i);
  });

  test('defaults to Math.random', () => {
    const result = rollPull(banner);

    expect(RARITIES).toContain(result.rarity);
  });
});

describe('grantPullResult', () => {
  test('adds a new item to the player, tagged with the banner as its source', async () => {
    const item = await createItem('new', 'rare');
    const player = await createPlayer('new');
    const banner = bannerDoc();

    const result = await grantPullResult(player._id, banner, item);

    expect(result).toEqual({ item, rarity: 'rare', isDuplicate: false, ticketsGranted: 0 });
    const saved = await User.findById(player._id);
    expect(saved.purchasedItems).toHaveLength(1);
    expect(saved.purchasedItems[0].item.toString()).toBe(item._id.toString());
    expect(saved.purchasedItems[0].source.kind).toBe('gacha');
    expect(saved.purchasedItems[0].source.refId.toString()).toBe(banner._id.toString());
    expect(saved.purchasedItems[0].source.label).toBe(banner.name);
    expect(saved.ticketBalance).toBe(0);
  });

  test('a newly granted item is equippable', async () => {
    const item = await createItem('equip', 'common');
    const player = await createPlayer('equip');

    await grantPullResult(player._id, bannerDoc(), item);

    const saved = await User.findById(player._id).populate('purchasedItems.item');
    const owned = saved.purchasedItems.map(p => p.item);
    expect(validateLoadoutSlots(owned, { nameIcon: item.value })).toEqual({ valid: true });
  });

  test.each(RARITIES)('a %s duplicate grants the configured tickets and no second copy', async rarity => {
    const item = await createItem(`dup-${rarity}`, rarity);
    const player = await createPlayer(`dup-${rarity}`);
    await grantPullResult(player._id, bannerDoc(), item);

    const result = await grantPullResult(player._id, bannerDoc(), item);

    const expectedTickets = DUPLICATE_TICKETS_BY_RARITY[rarity];
    expect(result).toEqual({ item, rarity, isDuplicate: true, ticketsGranted: expectedTickets });
    const saved = await User.findById(player._id);
    expect(saved.purchasedItems).toHaveLength(1);
    expect(saved.ticketBalance).toBe(expectedTickets);
  });

  test('duplicate tickets add to an existing balance', async () => {
    const item = await createItem('balance', 'common');
    const player = await createPlayer('balance', { ticketBalance: 4 });
    await grantPullResult(player._id, bannerDoc(), item);

    await grantPullResult(player._id, bannerDoc(), item);

    const saved = await User.findById(player._id);
    expect(saved.ticketBalance).toBe(4 + DUPLICATE_TICKETS_BY_RARITY.common);
  });

  test('two concurrent grants of one item yield one ownership and one ticket grant', async () => {
    const item = await createItem('race', 'rare');
    const player = await createPlayer('race');

    const results = await Promise.all([
      grantPullResult(player._id, bannerDoc(), item),
      grantPullResult(player._id, bannerDoc(), item),
    ]);

    const saved = await User.findById(player._id);
    expect(saved.purchasedItems).toHaveLength(1);
    expect(saved.ticketBalance).toBe(DUPLICATE_TICKETS_BY_RARITY.rare);
    expect(results.filter(r => r.isDuplicate)).toHaveLength(1);
    expect(results.filter(r => !r.isDuplicate)).toHaveLength(1);
  });

  test('many concurrent grants of one item never double-grant', async () => {
    const item = await createItem('storm', 'common');
    const player = await createPlayer('storm');

    await Promise.all(Array.from({ length: 6 }, () => grantPullResult(player._id, bannerDoc(), item)));

    const saved = await User.findById(player._id);
    expect(saved.purchasedItems).toHaveLength(1);
    expect(saved.ticketBalance).toBe(5 * DUPLICATE_TICKETS_BY_RARITY.common);
  });

  test('guests receive neither the item nor tickets', async () => {
    const item = await createItem('guest', 'common');
    const guest = await createPlayer('guest', { isGuest: true });

    await expect(grantPullResult(guest._id, bannerDoc(), item)).rejects.toMatchObject({
      code: 'grant_rejected',
    });

    const saved = await User.findById(guest._id);
    expect(saved.purchasedItems).toHaveLength(0);
    expect(saved.ticketBalance).toBe(0);
  });

  test('a guest who somehow already owns the item gets no tickets', async () => {
    const item = await createItem('guest-owner', 'epic');
    const guest = await createPlayer('guest-owner', { isGuest: true });
    await User.updateOne({ _id: guest._id }, { $push: { purchasedItems: { item: item._id } } });

    await expect(grantPullResult(guest._id, bannerDoc(), item)).rejects.toMatchObject({
      code: 'grant_rejected',
    });

    expect((await User.findById(guest._id)).ticketBalance).toBe(0);
  });

  test('an unknown user is rejected', async () => {
    const item = await createItem('ghost', 'common');

    await expect(
      grantPullResult(new mongoose.Types.ObjectId(), bannerDoc(), item)
    ).rejects.toMatchObject({ code: 'grant_rejected' });
  });
});

describe('grantItemOrTickets', () => {
  test('uses the caller-supplied source so other flows can reuse the grant', async () => {
    const item = await createItem('custom-source', 'rare');
    const player = await createPlayer('custom-source');
    const source = { kind: 'gacha', refId: new mongoose.Types.ObjectId(), label: `${PREFIX}-redeem` };

    const result = await grantItemOrTickets(player._id, item, source);

    expect(result).toEqual({ isDuplicate: false, ticketsGranted: 0 });
    const saved = await User.findById(player._id);
    expect(saved.purchasedItems[0].source.label).toBe(`${PREFIX}-redeem`);
  });
});
