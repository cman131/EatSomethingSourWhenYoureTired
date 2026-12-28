const mongoose = require('mongoose');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const gachaService = require('./gachaService');
const { PAID_PULL_COST, DUPLICATE_TICKETS_BY_RARITY } = require('./gachaConfig');
const { getNextClubMidnight } = require('./clubDay');
const { claimFreePull, buyPull, PullFailure } = require('./gachaPullService');

const PREFIX = 'tgp';

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  // The one-claim-per-day guarantee is a unique index, so make sure it exists before any test.
  await GachaPull.init();
});

async function cleanUp() {
  const users = await User.find({ displayName: new RegExp(`^${PREFIX}`) }).select('_id');
  const userIds = users.map(user => user._id);
  await GachaPull.deleteMany({ user: { $in: userIds } });
  await PointTransaction.deleteMany({ user: { $in: userIds } });
  await User.deleteMany({ _id: { $in: userIds } });
  await GachaBanner.deleteMany({ name: new RegExp(`^${PREFIX}`) });
  await ShopItem.deleteMany({ name: new RegExp(`^${PREFIX}`) });
}

afterAll(async () => {
  await cleanUp();
  await mongoose.connection.close();
});

beforeEach(cleanUp);
afterEach(() => jest.restoreAllMocks());

// Midday UTC is the same calendar day in the club timezone, so day keys are unambiguous.
const DAY_ONE = new Date('2030-03-12T16:00:00Z');
const DAY_TWO = new Date('2030-03-13T16:00:00Z');

async function createItem(suffix, rarity = 'common') {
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

async function createBanner(items) {
  return GachaBanner.create({
    name: `${PREFIX}-banner`,
    startsAt: new Date('2030-01-01T00:00:00Z'),
    endsAt: new Date('2031-01-01T00:00:00Z'),
    items: items.map(item => item._id),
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

// A single-item banner makes the roll deterministic without injecting an RNG.
async function setUpBanner(rarity = 'common') {
  const item = await createItem('only', rarity);
  const banner = await createBanner([item]);
  return { item, banner };
}

const reload = userId => User.findById(userId);

describe('claimFreePull', () => {
  test('grants the rolled item and records a free pull for the club day', async () => {
    const { item, banner } = await setUpBanner();
    const player = await createPlayer('free-ok');

    const result = await claimFreePull(player._id, DAY_ONE);

    expect(result).toMatchObject({
      pulled: true,
      isDuplicate: false,
      ticketsGranted: 0,
      rarity: 'common',
    });
    expect(result.item._id.toString()).toBe(item._id.toString());
    expect(result.nextFreePullAt).toEqual(getNextClubMidnight(DAY_ONE));

    const owned = (await reload(player._id)).purchasedItems.map(p => p.item.toString());
    expect(owned).toEqual([item._id.toString()]);

    const pulls = await GachaPull.find({ user: player._id });
    expect(pulls).toHaveLength(1);
    expect(pulls[0]).toMatchObject({
      source: 'free',
      claimDay: '2030-03-12',
      pointsSpent: 0,
      isDuplicate: false,
    });
    expect(pulls[0].banner.toString()).toBe(banner._id.toString());
  });

  test('a second claim on the same club day returns AlreadyClaimed without a second grant', async () => {
    await setUpBanner();
    const player = await createPlayer('free-twice');

    await claimFreePull(player._id, DAY_ONE);
    const second = await claimFreePull(player._id, new Date('2030-03-12T23:00:00Z'));

    expect(second).toEqual({ pulled: false, reason: PullFailure.AlreadyClaimed });
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(1);
    expect((await reload(player._id)).ticketBalance).toBe(0);
  });

  test('concurrent claims yield exactly one success', async () => {
    await setUpBanner();
    const player = await createPlayer('free-conc');

    const results = await Promise.all(
      Array.from({ length: 5 }, () => claimFreePull(player._id, DAY_ONE))
    );

    expect(results.filter(r => r.pulled)).toHaveLength(1);
    expect(results.filter(r => r.reason === PullFailure.AlreadyClaimed)).toHaveLength(4);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(1);
    expect((await reload(player._id)).purchasedItems).toHaveLength(1);
  });

  test('an unclaimed day is not carried over: the next day is an independent single claim', async () => {
    await setUpBanner();
    const player = await createPlayer('free-next-day');

    const dayOne = await claimFreePull(player._id, DAY_ONE);
    const dayTwo = await claimFreePull(player._id, DAY_TWO);
    const dayTwoAgain = await claimFreePull(player._id, DAY_TWO);

    expect(dayOne.pulled).toBe(true);
    expect(dayTwo.pulled).toBe(true);
    // The item is already owned by day two, so it converts to tickets rather than a new grant.
    expect(dayTwo.isDuplicate).toBe(true);
    expect(dayTwoAgain.reason).toBe(PullFailure.AlreadyClaimed);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(2);
  });

  test('a duplicate pull grants tickets and records them on the pull', async () => {
    await setUpBanner('rare');
    const player = await createPlayer('free-duplicate');

    await claimFreePull(player._id, DAY_ONE);
    const result = await claimFreePull(player._id, DAY_TWO);

    expect(result.isDuplicate).toBe(true);
    expect(result.ticketsGranted).toBe(DUPLICATE_TICKETS_BY_RARITY.rare);
    expect((await reload(player._id)).ticketBalance).toBe(DUPLICATE_TICKETS_BY_RARITY.rare);
    const pull = await GachaPull.findOne({ user: player._id, claimDay: '2030-03-13' });
    expect(pull).toMatchObject({
      isDuplicate: true,
      ticketsGranted: DUPLICATE_TICKETS_BY_RARITY.rare,
    });
  });

  test('returns NoBanner when no banner is running', async () => {
    const player = await createPlayer('free-no-banner');

    const result = await claimFreePull(player._id, DAY_ONE);

    expect(result).toEqual({ pulled: false, reason: PullFailure.NoBanner });
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
  });

  test('rejects guests and unknown users without writing anything', async () => {
    await setUpBanner();
    const guest = await User.create({ displayName: `${PREFIX}-guest`, isGuest: true });

    const guestResult = await claimFreePull(guest._id, DAY_ONE);
    const missingResult = await claimFreePull(new mongoose.Types.ObjectId(), DAY_ONE);

    expect(guestResult).toEqual({ pulled: false, reason: PullFailure.NotAllowed });
    expect(missingResult).toEqual({ pulled: false, reason: PullFailure.NotAllowed });
    expect(await GachaPull.countDocuments({ user: guest._id })).toBe(0);
  });

  test('a failed grant removes the log row so the member can retry the same day', async () => {
    await setUpBanner();
    const player = await createPlayer('free-gfail');
    jest.spyOn(gachaService, 'grantPullResult').mockRejectedValueOnce(new Error('boom'));

    await expect(claimFreePull(player._id, DAY_ONE)).rejects.toThrow('boom');
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
    expect((await reload(player._id)).purchasedItems).toHaveLength(0);

    const retry = await claimFreePull(player._id, DAY_ONE);
    expect(retry.pulled).toBe(true);
  });
});

describe('buyPull', () => {
  test('debits the exact cost, writes one ledger row, and records a paid pull', async () => {
    const { item, banner } = await setUpBanner();
    const player = await createPlayer('paid-ok', { pointsBalance: PAID_PULL_COST + 10 });

    const result = await buyPull(player._id, DAY_ONE);

    expect(result).toMatchObject({ pulled: true, isDuplicate: false, rarity: 'common' });
    expect(result.item._id.toString()).toBe(item._id.toString());
    expect((await reload(player._id)).pointsBalance).toBe(10);

    const ledger = await PointTransaction.find({ user: player._id });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ type: 'gacha_pull', amount: -PAID_PULL_COST });
    expect(ledger[0].metadata.bannerId.toString()).toBe(banner._id.toString());
    expect(ledger[0].metadata.itemId.toString()).toBe(item._id.toString());

    const pulls = await GachaPull.find({ user: player._id });
    expect(pulls).toHaveLength(1);
    expect(pulls[0]).toMatchObject({ source: 'paid', pointsSpent: PAID_PULL_COST });
    expect(pulls[0].claimDay).toBeUndefined();
  });

  test('paid pulls are not limited per day', async () => {
    await setUpBanner();
    const player = await createPlayer('paid-many', { pointsBalance: PAID_PULL_COST * 3 });

    const results = [];
    for (let i = 0; i < 3; i += 1) {
      results.push(await buyPull(player._id, DAY_ONE));
    }

    expect(results.every(r => r.pulled)).toBe(true);
    expect((await reload(player._id)).pointsBalance).toBe(0);
    expect(await GachaPull.countDocuments({ user: player._id, source: 'paid' })).toBe(3);
  });

  test('reports when the free pull is next available', async () => {
    await setUpBanner();
    const player = await createPlayer('paid-next-free', { pointsBalance: PAID_PULL_COST * 2 });

    const beforeFree = await buyPull(player._id, DAY_ONE);
    await claimFreePull(player._id, DAY_ONE);
    const afterFree = await buyPull(player._id, DAY_ONE);

    expect(beforeFree.nextFreePullAt).toEqual(DAY_ONE);
    expect(afterFree.nextFreePullAt).toEqual(getNextClubMidnight(DAY_ONE));
  });

  test('insufficient balance changes nothing and reports the shortfall', async () => {
    await setUpBanner();
    const player = await createPlayer('paid-short', { pointsBalance: PAID_PULL_COST - 7 });

    const result = await buyPull(player._id, DAY_ONE);

    expect(result).toEqual({
      pulled: false,
      reason: PullFailure.InsufficientBalance,
      pointsNeeded: 7,
    });
    expect((await reload(player._id)).pointsBalance).toBe(PAID_PULL_COST - 7);
    expect(await PointTransaction.countDocuments({ user: player._id })).toBe(0);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
  });

  test('concurrent pulls cannot overspend the balance', async () => {
    await setUpBanner();
    const player = await createPlayer('paid-conc', { pointsBalance: PAID_PULL_COST });

    const results = await Promise.all(
      Array.from({ length: 4 }, () => buyPull(player._id, DAY_ONE))
    );

    expect(results.filter(r => r.pulled)).toHaveLength(1);
    expect((await reload(player._id)).pointsBalance).toBe(0);
    expect(await PointTransaction.countDocuments({ user: player._id })).toBe(1);
  });

  test('a forced grant failure restores points and leaves no ledger or log rows', async () => {
    await setUpBanner();
    const player = await createPlayer('paid-gfail', { pointsBalance: PAID_PULL_COST });
    jest.spyOn(gachaService, 'grantPullResult').mockRejectedValueOnce(new Error('boom'));

    await expect(buyPull(player._id, DAY_ONE)).rejects.toThrow('boom');

    expect((await reload(player._id)).pointsBalance).toBe(PAID_PULL_COST);
    expect(await PointTransaction.countDocuments({ user: player._id })).toBe(0);
    expect(await GachaPull.countDocuments({ user: player._id })).toBe(0);
  });

  test('returns NoBanner without charging when no banner is running', async () => {
    const player = await createPlayer('paid-no-banner', { pointsBalance: PAID_PULL_COST });

    const result = await buyPull(player._id, DAY_ONE);

    expect(result).toEqual({ pulled: false, reason: PullFailure.NoBanner });
    expect((await reload(player._id)).pointsBalance).toBe(PAID_PULL_COST);
  });

  test('rejects guests and unknown users', async () => {
    await setUpBanner();
    const guest = await User.create({
      displayName: `${PREFIX}-paid-guest`,
      isGuest: true,
      pointsBalance: PAID_PULL_COST,
    });

    expect(await buyPull(guest._id, DAY_ONE)).toEqual({
      pulled: false,
      reason: PullFailure.NotAllowed,
    });
    expect(await buyPull(new mongoose.Types.ObjectId(), DAY_ONE)).toEqual({
      pulled: false,
      reason: PullFailure.NotAllowed,
    });
    expect((await reload(guest._id)).pointsBalance).toBe(PAID_PULL_COST);
  });

  test('the ledger sum equals the balance after paid pulls and a failed pull', async () => {
    await setUpBanner();
    const starting = PAID_PULL_COST * 3;
    const player = await createPlayer('paid-ledger', { pointsBalance: starting });
    // Seed the ledger with the opening balance, as a real award would have.
    await PointTransaction.create({ user: player._id, type: 'admin_adjustment', amount: starting });

    await buyPull(player._id, DAY_ONE);
    jest.spyOn(gachaService, 'grantPullResult').mockRejectedValueOnce(new Error('boom'));
    await expect(buyPull(player._id, DAY_ONE)).rejects.toThrow('boom');
    await buyPull(player._id, DAY_ONE);

    const [{ total }] = await PointTransaction.aggregate([
      { $match: { user: player._id } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    expect((await reload(player._id)).pointsBalance).toBe(total);
    expect(total).toBe(PAID_PULL_COST);
  });
});
