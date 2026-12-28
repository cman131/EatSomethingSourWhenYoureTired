const mongoose = require('mongoose');
const User = require('../models/User');
const GachaPull = require('../models/GachaPull');
const { getClaimCounts, MAX_RANGE_DAYS } = require('./gachaStatsService');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await GachaPull.init();
});

afterAll(async () => {
  await mongoose.connection.close();
});

const bannerId = new mongoose.Types.ObjectId();
const itemId = new mongoose.Types.ObjectId();
let userA;
let userB;
let guest;

// 2026-06-29 is a Monday, so 2026-07-05 (Sun) closes that week and 2026-07-06 (Mon) opens the next.
function pullFor(user, claimDay, overrides = {}) {
  return {
    user: user._id,
    banner: bannerId,
    source: 'free',
    item: itemId,
    rarity: 'common',
    claimDay,
    ...overrides,
  };
}

function dailyMap(result) {
  return Object.fromEntries(result.daily.map(row => [row.day, row.claimers]));
}

function weeklyMap(result) {
  return Object.fromEntries(result.weekly.map(row => [row.weekStart.toISOString().slice(0, 10), row.claimers]));
}

async function createUser(suffix, extra = {}) {
  return User.create({
    displayName: `test-gstats-${suffix}`,
    email: `test-gstats-${suffix}@example.com`,
    password: 'password123',
    clubAffiliation: 'Charleston',
    ...extra,
  });
}

beforeEach(async () => {
  await User.deleteMany({ displayName: /^test-gstats/ });
  userA = await createUser('a');
  userB = await createUser('b');
  guest = await User.create({ displayName: 'test-gstats-guest', isGuest: true });
});

afterEach(async () => {
  await GachaPull.deleteMany({ user: { $in: [userA._id, userB._id, guest._id] } });
});

describe('getClaimCounts', () => {
  test('counts one user claiming on two days once per day and once per week', async () => {
    await GachaPull.create(pullFor(userA, '2026-07-01'));
    await GachaPull.create(pullFor(userA, '2026-07-02'));

    const result = await getClaimCounts({ from: '2026-07-01', to: '2026-07-02' });

    expect(dailyMap(result)).toEqual({ '2026-07-01': 1, '2026-07-02': 1 });
    expect(weeklyMap(result)).toEqual({ '2026-06-29': 1 });
  });

  test('counts distinct users per day and per week', async () => {
    await GachaPull.create(pullFor(userA, '2026-07-01'));
    await GachaPull.create(pullFor(userB, '2026-07-01'));
    await GachaPull.create(pullFor(userB, '2026-07-02'));

    const result = await getClaimCounts({ from: '2026-07-01', to: '2026-07-02' });

    expect(dailyMap(result)).toEqual({ '2026-07-01': 2, '2026-07-02': 1 });
    expect(weeklyMap(result)).toEqual({ '2026-06-29': 2 });
  });

  test('ignores paid and ticket pulls', async () => {
    await GachaPull.create(pullFor(userA, undefined, { source: 'paid', claimDay: undefined }));
    await GachaPull.create(pullFor(userB, undefined, { source: 'ticket', claimDay: undefined }));

    const result = await getClaimCounts({ from: '2026-07-01', to: '2026-07-02' });

    expect(dailyMap(result)).toEqual({ '2026-07-01': 0, '2026-07-02': 0 });
    expect(weeklyMap(result)).toEqual({ '2026-06-29': 0 });
  });

  test('excludes guest accounts even when they hold a free pull row', async () => {
    await GachaPull.create(pullFor(userA, '2026-07-01'));
    await GachaPull.create(pullFor(guest, '2026-07-01'));

    const result = await getClaimCounts({ from: '2026-07-01', to: '2026-07-01' });

    expect(dailyMap(result)).toEqual({ '2026-07-01': 1 });
    expect(weeklyMap(result)).toEqual({ '2026-06-29': 1 });
  });

  test('includes days with no claims as zero', async () => {
    await GachaPull.create(pullFor(userA, '2026-07-01'));

    const result = await getClaimCounts({ from: '2026-06-30', to: '2026-07-02' });

    expect(result.daily.map(row => row.day)).toEqual(['2026-06-30', '2026-07-01', '2026-07-02']);
    expect(dailyMap(result)).toEqual({ '2026-06-30': 0, '2026-07-01': 1, '2026-07-02': 0 });
  });

  test('splits weeks on the Monday boundary from getWeekStart', async () => {
    await GachaPull.create(pullFor(userA, '2026-07-05')); // Sunday, closes week of 06-29
    await GachaPull.create(pullFor(userA, '2026-07-06')); // Monday, opens week of 07-06
    await GachaPull.create(pullFor(userB, '2026-07-06'));

    const result = await getClaimCounts({ from: '2026-07-05', to: '2026-07-06' });

    expect(weeklyMap(result)).toEqual({ '2026-06-29': 1, '2026-07-06': 2 });
    expect(result.weekly.map(row => row.weekStart.toISOString().slice(0, 10))).toEqual(['2026-06-29', '2026-07-06']);
  });

  test('only counts claims inside the requested range', async () => {
    await GachaPull.create(pullFor(userA, '2026-06-30'));
    await GachaPull.create(pullFor(userB, '2026-07-01'));

    const result = await getClaimCounts({ from: '2026-07-01', to: '2026-07-01' });

    expect(dailyMap(result)).toEqual({ '2026-07-01': 1 });
    expect(weeklyMap(result)).toEqual({ '2026-06-29': 1 });
  });

  test('rejects a range longer than the cap', async () => {
    await expect(getClaimCounts({ from: '2026-01-01', to: '2026-12-31' })).rejects.toThrow(RangeError);
    expect(MAX_RANGE_DAYS).toBeGreaterThan(0);
  });

  test('accepts a range of exactly the cap', async () => {
    const result = await getClaimCounts({ from: '2026-01-01', to: '2026-04-02' }); // 92 days
    expect(result.daily).toHaveLength(MAX_RANGE_DAYS);
  });

  test('rejects malformed or inverted ranges', async () => {
    await expect(getClaimCounts({ from: 'nope', to: '2026-07-01' })).rejects.toThrow(TypeError);
    await expect(getClaimCounts({ from: '2026-07-02', to: '2026-07-01' })).rejects.toThrow(RangeError);
  });
});
