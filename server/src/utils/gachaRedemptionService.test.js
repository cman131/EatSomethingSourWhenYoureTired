const mongoose = require('mongoose');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const GachaPull = require('../models/GachaPull');
const { TICKET_REDEMPTION_COST_BY_RARITY } = require('./gachaConfig');
const { redeemItem, RedemptionFailure } = require('./gachaRedemptionService');

const PREFIX = 'test-gacha-redeem';
const HOUR = 60 * 60 * 1000;
const now = new Date('2030-06-15T12:00:00Z');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
});

async function cleanUp() {
  const users = await User.find({ displayName: new RegExp(`^${PREFIX}`) }).select('_id');
  await GachaPull.deleteMany({ user: { $in: users.map(u => u._id) } });
  await User.deleteMany({ displayName: new RegExp(`^${PREFIX}`) });
  await GachaBanner.deleteMany({ name: new RegExp(`^${PREFIX}`) });
  await ShopItem.deleteMany({ name: new RegExp(`^${PREFIX}`) });
}

afterAll(async () => {
  await cleanUp();
  await mongoose.connection.close();
});

beforeEach(cleanUp);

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

function createBanner(suffix, items, { startsAt, endsAt } = {}) {
  return GachaBanner.create({
    name: `${PREFIX}-banner-${suffix}`,
    startsAt: startsAt ?? new Date(now.getTime() - HOUR),
    endsAt: endsAt ?? new Date(now.getTime() + HOUR),
    items: items.map(item => item._id),
  });
}

function createPlayer(suffix, overrides = {}) {
  return User.create({
    displayName: `${PREFIX}-${suffix}`,
    email: `${PREFIX}-${suffix}@example.com`,
    password: 'password123',
    clubAffiliation: 'Charleston',
    ...overrides,
  });
}

const reload = userId => User.findById(userId).lean();

describe('redeemItem', () => {
  const commonCost = TICKET_REDEMPTION_COST_BY_RARITY.common;
  const rareCost = TICKET_REDEMPTION_COST_BY_RARITY.rare;

  let common;
  let rare;
  let banner;

  beforeEach(async () => {
    common = await createItem('common', 'common');
    rare = await createItem('rare', 'rare');
    banner = await createBanner('current', [common, rare]);
  });

  test('spends exactly the rarity cost and grants the item with a gacha source', async () => {
    const player = await createPlayer('happy', { ticketBalance: rareCost + 7 });

    const result = await redeemItem(player._id, rare._id, now);

    expect(result.redeemed).toBe(true);
    expect(result.ticketsSpent).toBe(rareCost);
    expect(result.item._id.toString()).toBe(rare._id.toString());
    expect(result.rarity).toBe('rare');

    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBe(7);
    expect(stored.purchasedItems).toHaveLength(1);
    expect(stored.purchasedItems[0].item.toString()).toBe(rare._id.toString());
    expect(stored.purchasedItems[0].source).toMatchObject({
      kind: 'gacha',
      label: banner.name,
    });
    expect(stored.purchasedItems[0].source.refId.toString()).toBe(banner._id.toString());
  });

  test('accepts the item id as a string', async () => {
    const player = await createPlayer('string-id', { ticketBalance: commonCost });

    const result = await redeemItem(player._id, common._id.toString(), now);

    expect(result.redeemed).toBe(true);
    expect((await reload(player._id)).ticketBalance).toBe(0);
  });

  test('records a ticket pull row with the tickets spent', async () => {
    const player = await createPlayer('pull-row', { ticketBalance: commonCost });

    await redeemItem(player._id, common._id, now);

    const pulls = await GachaPull.find({ user: player._id }).lean();
    expect(pulls).toHaveLength(1);
    expect(pulls[0]).toMatchObject({
      source: 'ticket',
      rarity: 'common',
      ticketsSpent: commonCost,
      ticketsGranted: 0,
      pointsSpent: 0,
      isDuplicate: false,
    });
    expect(pulls[0].item.toString()).toBe(common._id.toString());
    expect(pulls[0].banner.toString()).toBe(banner._id.toString());
    expect(pulls[0].claimDay).toBeUndefined();
  });

  test('refuses an owned item, spends nothing and records no pull', async () => {
    const player = await createPlayer('owned', {
      ticketBalance: 500,
      purchasedItems: [{ item: common._id }],
    });

    const result = await redeemItem(player._id, common._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.AlreadyOwned });
    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBe(500);
    expect(stored.purchasedItems).toHaveLength(1);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
  });

  test('reports the shortfall when tickets are insufficient and spends nothing', async () => {
    const player = await createPlayer('short', { ticketBalance: rareCost - 4 });

    const result = await redeemItem(player._id, rare._id, now);

    expect(result).toEqual({
      redeemed: false,
      reason: RedemptionFailure.InsufficientTickets,
      shortfall: 4,
    });
    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBe(rareCost - 4);
    expect(stored.purchasedItems).toHaveLength(0);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
  });

  test('rejects an item that is not on the current banner', async () => {
    const stray = await createItem('stray', 'common');
    const player = await createPlayer('stray', { ticketBalance: 500 });

    const result = await redeemItem(player._id, stray._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.ItemNotAvailable });
    expect((await reload(player._id)).ticketBalance).toBe(500);
  });

  test('rejects an item that only belongs to an ended banner', async () => {
    const old = await createItem('old', 'common');
    await createBanner('ended', [old], {
      startsAt: new Date(now.getTime() - 48 * HOUR),
      endsAt: new Date(now.getTime() - 24 * HOUR),
    });
    const player = await createPlayer('ended', { ticketBalance: 500 });

    const result = await redeemItem(player._id, old._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.ItemNotAvailable });
    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBe(500);
    expect(stored.purchasedItems).toHaveLength(0);
  });

  test('rejects an item that only belongs to a future banner', async () => {
    const upcoming = await createItem('upcoming', 'common');
    await createBanner('future', [upcoming], {
      startsAt: new Date(now.getTime() + 24 * HOUR),
      endsAt: new Date(now.getTime() + 48 * HOUR),
    });
    const player = await createPlayer('future', { ticketBalance: 500 });

    const result = await redeemItem(player._id, upcoming._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.ItemNotAvailable });
    expect((await reload(player._id)).ticketBalance).toBe(500);
  });

  test('rejects every item when no banner is running', async () => {
    const player = await createPlayer('no-banner', { ticketBalance: 500 });
    const later = new Date(now.getTime() + 24 * HOUR);

    const result = await redeemItem(player._id, common._id, later);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.ItemNotAvailable });
    expect((await reload(player._id)).ticketBalance).toBe(500);
  });

  test('rejects a guest account without spending or granting', async () => {
    const guest = await createPlayer('guest', { isGuest: true, ticketBalance: 500 });

    const result = await redeemItem(guest._id, common._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.UserNotFound });
    const stored = await reload(guest._id);
    expect(stored.ticketBalance).toBe(500);
    expect(stored.purchasedItems).toHaveLength(0);
  });

  test('rejects an unknown user', async () => {
    const result = await redeemItem(new mongoose.Types.ObjectId(), common._id, now);

    expect(result).toEqual({ redeemed: false, reason: RedemptionFailure.UserNotFound });
  });

  test('two concurrent redemptions with tickets for only one result in one grant', async () => {
    const player = await createPlayer('race', { ticketBalance: commonCost });

    const results = await Promise.all([
      redeemItem(player._id, common._id, now),
      redeemItem(player._id, common._id, now),
    ]);

    expect(results.filter(r => r.redeemed)).toHaveLength(1);
    expect(results.filter(r => !r.redeemed)).toHaveLength(1);
    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBe(0);
    expect(stored.purchasedItems).toHaveLength(1);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(1);
  });

  test('two concurrent redemptions of different items cannot overspend a single item worth of tickets', async () => {
    const player = await createPlayer('race-two', { ticketBalance: rareCost });

    const results = await Promise.all([
      redeemItem(player._id, rare._id, now),
      redeemItem(player._id, common._id, now),
    ]);

    const stored = await reload(player._id);
    expect(stored.ticketBalance).toBeGreaterThanOrEqual(0);
    expect(stored.ticketBalance).toBe(
      rareCost - results.filter(r => r.redeemed).reduce((sum, r) => sum + r.ticketsSpent, 0)
    );
  });

  test('unspent tickets carry over untouched when a new banner starts', async () => {
    const player = await createPlayer('carry', { ticketBalance: commonCost + 3 });
    const nextItem = await createItem('next', 'common');
    const nextStart = new Date(now.getTime() + 24 * HOUR);
    await createBanner('next', [nextItem], {
      startsAt: nextStart,
      endsAt: new Date(nextStart.getTime() + 24 * HOUR),
    });

    await redeemItem(player._id, common._id, now);
    expect((await reload(player._id)).ticketBalance).toBe(3);

    const duringNext = new Date(nextStart.getTime() + HOUR);
    const missed = await redeemItem(player._id, common._id, duringNext);
    expect(missed).toEqual({ redeemed: false, reason: RedemptionFailure.ItemNotAvailable });
    expect((await reload(player._id)).ticketBalance).toBe(3);

    await User.updateOne({ _id: player._id }, { $inc: { ticketBalance: commonCost } });
    const result = await redeemItem(player._id, nextItem._id, duringNext);
    expect(result.redeemed).toBe(true);
    expect((await reload(player._id)).ticketBalance).toBe(3);
  });
});
