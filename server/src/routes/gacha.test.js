const mongoose = require('mongoose');
const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const { PAID_PULL_COST, TICKET_REDEMPTION_COST_BY_RARITY } = require('../utils/gachaConfig');
const { getClubDayKey } = require('../utils/clubDay');

const PREFIX = 'tgr';
const HOUR = 60 * 60 * 1000;

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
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

// Mirrors the mount in server.js: no mount-level auth, so each route decides for itself.
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/gacha', require('./gacha'));
  return app;
}

const app = buildApp();

function tokenFor(user) {
  return jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET);
}

function authed(req, user) {
  return req.set('Authorization', `Bearer ${tokenFor(user)}`);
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

function createGuest(suffix) {
  return User.create({
    displayName: `${PREFIX}-${suffix}`,
    isGuest: true,
    clubAffiliation: 'Charleston',
  });
}

function createAdmin(suffix) {
  return createPlayer(suffix, { isAdmin: true });
}

function createItem(suffix, rarity = 'common') {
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
  const now = Date.now();
  return GachaBanner.create({
    name: `${PREFIX}-banner-${suffix}`,
    startsAt: startsAt ?? new Date(now - HOUR),
    endsAt: endsAt ?? new Date(now + HOUR),
    items: items.map(item => item._id),
  });
}

// One common item makes every roll deterministic.
async function setUpRunningBanner() {
  const item = await createItem('only');
  const banner = await createBanner('running', [item]);
  return { item, banner };
}

describe('GET /api/gacha/banner', () => {
  test('lets an anonymous visitor read the banner, items by rarity and config, with no balances', async () => {
    const { item } = await setUpRunningBanner();

    const res = await request(app).get('/api/gacha/banner');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const { banner, config } = res.body.data;
    expect(banner.name).toBe(`${PREFIX}-banner-running`);
    expect(banner.timeRemainingMs).toBeGreaterThan(0);
    const common = banner.itemsByRarity.find(group => group.rarity === 'common');
    expect(common.items.map(i => i.name)).toEqual([item.name]);
    expect(config.paidPullCost).toBe(PAID_PULL_COST);
    expect(res.body.data).not.toHaveProperty('pointsBalance');
    expect(res.body.data).not.toHaveProperty('ticketBalance');
    expect(res.body.data).not.toHaveProperty('freePullAvailable');
    expect(res.body.data).not.toHaveProperty('nextFreePullAt');
  });

  test('lets a guest read the banner without balances', async () => {
    await setUpRunningBanner();
    const guest = await createGuest('guest-read');

    const res = await authed(request(app).get('/api/gacha/banner'), guest);

    expect(res.status).toBe(200);
    expect(res.body.data.banner.name).toBe(`${PREFIX}-banner-running`);
    expect(res.body.data).not.toHaveProperty('pointsBalance');
    expect(res.body.data).not.toHaveProperty('ticketBalance');
    expect(res.body.data).not.toHaveProperty('freePullAvailable');
  });

  test('ignores an invalid token and serves the anonymous view', async () => {
    await setUpRunningBanner();

    const res = await request(app).get('/api/gacha/banner').set('Authorization', 'Bearer not-a-token');

    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('pointsBalance');
  });

  test('gives a signed-in member their balances and an available free pull', async () => {
    await setUpRunningBanner();
    const member = await createPlayer('member-read', { pointsBalance: 120, ticketBalance: 7 });

    const res = await authed(request(app).get('/api/gacha/banner'), member);

    expect(res.status).toBe(200);
    expect(res.body.data.pointsBalance).toBe(120);
    expect(res.body.data.ticketBalance).toBe(7);
    expect(res.body.data.freePullAvailable).toBe(true);
    expect(new Date(res.body.data.nextFreePullAt).getTime()).not.toBeNaN();
  });

  test('reports the free pull as used after today\'s claim', async () => {
    const { item, banner } = await setUpRunningBanner();
    const member = await createPlayer('member-claimed');
    await GachaPull.create({
      user: member._id,
      banner: banner._id,
      source: 'free',
      item: item._id,
      rarity: 'common',
      claimDay: getClubDayKey(new Date()),
    });

    const res = await authed(request(app).get('/api/gacha/banner'), member);

    expect(res.body.data.freePullAvailable).toBe(false);
    expect(new Date(res.body.data.nextFreePullAt).getTime()).toBeGreaterThan(Date.now());
  });

  test('omits the banner and pull options when none is running, and names the next start', async () => {
    const item = await createItem('future');
    const startsAt = new Date(Date.now() + 48 * HOUR);
    await createBanner('future', [item], { startsAt, endsAt: new Date(startsAt.getTime() + HOUR) });
    const member = await createPlayer('member-nobanner', { pointsBalance: 50, ticketBalance: 2 });

    const res = await authed(request(app).get('/api/gacha/banner'), member);

    expect(res.status).toBe(200);
    expect(res.body.data.banner).toBeNull();
    expect(new Date(res.body.data.nextBannerStartsAt).getTime()).toBe(startsAt.getTime());
    expect(res.body.data).not.toHaveProperty('freePullAvailable');
    expect(res.body.data).not.toHaveProperty('nextFreePullAt');
    expect(res.body.data.pointsBalance).toBe(50);
    expect(res.body.data.ticketBalance).toBe(2);
  });

  test('never includes another user\'s data or raw model fields', async () => {
    await setUpRunningBanner();
    const member = await createPlayer('member-self', { pointsBalance: 10 });
    await createPlayer('member-other', { pointsBalance: 9999, ticketBalance: 888 });

    const res = await authed(request(app).get('/api/gacha/banner'), member);

    const body = JSON.stringify(res.body);
    expect(body).not.toContain('9999');
    expect(body).not.toContain(`${PREFIX}-member-other`);
    expect(body).not.toContain('"__v"');
    expect(body).not.toContain('password');
  });
});

describe('POST /api/gacha/pull/free', () => {
  test('rejects an anonymous request with 401', async () => {
    await setUpRunningBanner();

    const res = await request(app).post('/api/gacha/pull/free');

    expect(res.status).toBe(401);
  });

  test('rejects a guest with 403', async () => {
    await setUpRunningBanner();
    const guest = await createGuest('guest-free');

    const res = await authed(request(app).post('/api/gacha/pull/free'), guest);

    expect(res.status).toBe(403);
    expect(await GachaPull.countDocuments({ user: guest._id })).toBe(0);
  });

  test('grants the item and returns a DTO-shaped result', async () => {
    const { item } = await setUpRunningBanner();
    const member = await createPlayer('member-free');

    const res = await authed(request(app).post('/api/gacha/pull/free'), member);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.item.name).toBe(item.name);
    expect(res.body.data.rarity).toBe('common');
    expect(res.body.data.isDuplicate).toBe(false);
    expect(res.body.data).toHaveProperty('nextFreePullAt');
    expect(JSON.stringify(res.body)).not.toContain('"__v"');
    const stored = await User.findById(member._id);
    expect(stored.purchasedItems.map(p => String(p.item))).toEqual([String(item._id)]);
  });

  test('maps a repeat claim on the same day to 409', async () => {
    await setUpRunningBanner();
    const member = await createPlayer('member-free-twice');
    await authed(request(app).post('/api/gacha/pull/free'), member);

    const res = await authed(request(app).post('/api/gacha/pull/free'), member);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/already/i);
  });

  test('maps no running banner to 404', async () => {
    const member = await createPlayer('member-free-nobanner');

    const res = await authed(request(app).post('/api/gacha/pull/free'), member);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/banner/i);
  });
});

describe('POST /api/gacha/pull/paid', () => {
  test('rejects an anonymous request with 401', async () => {
    await setUpRunningBanner();

    const res = await request(app).post('/api/gacha/pull/paid');

    expect(res.status).toBe(401);
  });

  test('rejects a guest with 403 and spends nothing', async () => {
    await setUpRunningBanner();
    const guest = await createGuest('guest-paid');

    const res = await authed(request(app).post('/api/gacha/pull/paid'), guest);

    expect(res.status).toBe(403);
    expect(await GachaPull.countDocuments({ user: guest._id })).toBe(0);
  });

  test('spends points and returns the pulled item', async () => {
    const { item } = await setUpRunningBanner();
    const member = await createPlayer('member-paid', { pointsBalance: PAID_PULL_COST + 5 });

    const res = await authed(request(app).post('/api/gacha/pull/paid'), member);

    expect(res.status).toBe(200);
    expect(res.body.data.item.name).toBe(item.name);
    const stored = await User.findById(member._id);
    expect(stored.pointsBalance).toBe(5);
  });

  test('maps insufficient balance to 400 and reports the shortfall', async () => {
    await setUpRunningBanner();
    const member = await createPlayer('member-paid-poor', { pointsBalance: PAID_PULL_COST - 10 });

    const res = await authed(request(app).post('/api/gacha/pull/paid'), member);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/insufficient/i);
    expect(res.body.data.pointsNeeded).toBe(10);
  });

  test('maps no running banner to 404', async () => {
    const member = await createPlayer('member-paid-nobanner', { pointsBalance: 100 });

    const res = await authed(request(app).post('/api/gacha/pull/paid'), member);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/gacha/redeem', () => {
  test('rejects an anonymous request with 401', async () => {
    const { item } = await setUpRunningBanner();

    const res = await request(app).post('/api/gacha/redeem').send({ itemId: item._id.toString() });

    expect(res.status).toBe(401);
  });

  test('rejects a guest with 403', async () => {
    const { item } = await setUpRunningBanner();
    const guest = await createGuest('guest-redeem');

    const res = await authed(request(app).post('/api/gacha/redeem'), guest)
      .send({ itemId: item._id.toString() });

    expect(res.status).toBe(403);
  });

  test('rejects a missing or malformed itemId with 400', async () => {
    await setUpRunningBanner();
    const member = await createPlayer('member-redeem-bad');

    const missing = await authed(request(app).post('/api/gacha/redeem'), member).send({});
    const malformed = await authed(request(app).post('/api/gacha/redeem'), member)
      .send({ itemId: { $gt: '' } });

    expect(missing.status).toBe(400);
    expect(malformed.status).toBe(400);
  });

  test('spends tickets and grants the chosen item', async () => {
    const { item } = await setUpRunningBanner();
    const cost = TICKET_REDEMPTION_COST_BY_RARITY.common;
    const member = await createPlayer('member-redeem', { ticketBalance: cost + 3 });

    const res = await authed(request(app).post('/api/gacha/redeem'), member)
      .send({ itemId: item._id.toString() });

    expect(res.status).toBe(200);
    expect(res.body.data.item.name).toBe(item.name);
    expect(res.body.data.ticketsSpent).toBe(cost);
    const stored = await User.findById(member._id);
    expect(stored.ticketBalance).toBe(3);
  });

  test('maps insufficient tickets to 400 with the shortfall', async () => {
    const { item } = await setUpRunningBanner();
    const cost = TICKET_REDEMPTION_COST_BY_RARITY.common;
    const member = await createPlayer('member-redeem-poor', { ticketBalance: cost - 4 });

    const res = await authed(request(app).post('/api/gacha/redeem'), member)
      .send({ itemId: item._id.toString() });

    expect(res.status).toBe(400);
    expect(res.body.data.shortfall).toBe(4);
  });

  test('maps an already-owned item to 409', async () => {
    const { item } = await setUpRunningBanner();
    const cost = TICKET_REDEMPTION_COST_BY_RARITY.common;
    const member = await createPlayer('member-redeem-owned', {
      ticketBalance: cost,
      purchasedItems: [{ item: item._id, source: { kind: 'gacha' } }],
    });

    const res = await authed(request(app).post('/api/gacha/redeem'), member)
      .send({ itemId: item._id.toString() });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already own/i);
  });

  test('maps an item that is not on the current banner to 404', async () => {
    await setUpRunningBanner();
    const stray = await createItem('stray');
    const member = await createPlayer('member-redeem-stray', { ticketBalance: 500 });

    const res = await authed(request(app).post('/api/gacha/redeem'), member)
      .send({ itemId: stray._id.toString() });

    expect(res.status).toBe(404);
  });
});

describe('GET /api/gacha/admin/claims', () => {
  const today = () => getClubDayKey(new Date());

  test('rejects an anonymous request with 401', async () => {
    const res = await request(app).get(`/api/gacha/admin/claims?from=${today()}&to=${today()}`);

    expect(res.status).toBe(401);
  });

  test('rejects a non-admin member with 403', async () => {
    const member = await createPlayer('member-claims');

    const res = await authed(request(app).get(`/api/gacha/admin/claims?from=${today()}&to=${today()}`), member);

    expect(res.status).toBe(403);
  });

  test('returns daily and weekly claim counts for an admin', async () => {
    const { item, banner } = await setUpRunningBanner();
    const admin = await createAdmin('admin-claims');
    const member = await createPlayer('member-claimer');
    await GachaPull.create({
      user: member._id,
      banner: banner._id,
      source: 'free',
      item: item._id,
      rarity: 'common',
      claimDay: today(),
    });

    const res = await authed(request(app).get(`/api/gacha/admin/claims?from=${today()}&to=${today()}`), admin);

    expect(res.status).toBe(200);
    expect(res.body.data.daily).toEqual([{ day: today(), claimers: 1 }]);
    expect(res.body.data.weekly).toHaveLength(1);
    expect(res.body.data.weekly[0].claimers).toBe(1);
  });

  test('rejects a missing, malformed, inverted or oversized range with 400', async () => {
    const admin = await createAdmin('admin-claims-bad');

    const cases = [
      '',
      '?from=2030-01-01',
      '?from=yesterday&to=2030-01-02',
      '?from=2030-02-30&to=2030-03-01',
      '?from=2030-01-05&to=2030-01-01',
      '?from=2030-01-01&to=2031-01-01',
    ];
    for (const query of cases) {
      const res = await authed(request(app).get(`/api/gacha/admin/claims${query}`), admin);
      expect([query, res.status]).toEqual([query, 400]);
    }
  });
});

describe('POST /api/gacha/admin/seed', () => {
  const definition = suffix => ({
    name: `${PREFIX}-seeded-${suffix}`,
    startsAt: '2031-01-01T00:00:00Z',
    endsAt: '2031-02-01T00:00:00Z',
    items: [
      { name: `${PREFIX}-seed-item-${suffix}`, description: 'Seeded', category: 'nameIcon', value: 'v', rarity: 'rare' },
    ],
  });

  test('rejects an anonymous request with 401', async () => {
    const res = await request(app).post('/api/gacha/admin/seed').send({ banners: [definition('a')] });

    expect(res.status).toBe(401);
  });

  test('rejects a non-admin member with 403 and writes nothing', async () => {
    const member = await createPlayer('member-seed');

    const res = await authed(request(app).post('/api/gacha/admin/seed'), member)
      .send({ banners: [definition('b')] });

    expect(res.status).toBe(403);
    expect(await GachaBanner.countDocuments({ name: `${PREFIX}-seeded-b` })).toBe(0);
  });

  test('seeds banners idempotently for an admin', async () => {
    const admin = await createAdmin('admin-seed');
    const body = { banners: [definition('c')] };

    const first = await authed(request(app).post('/api/gacha/admin/seed'), admin).send(body);
    const second = await authed(request(app).post('/api/gacha/admin/seed'), admin).send(body);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await GachaBanner.countDocuments({ name: `${PREFIX}-seeded-c` })).toBe(1);
    expect(await ShopItem.countDocuments({ name: `${PREFIX}-seed-item-c` })).toBe(1);
  });

  test('rejects a malformed body with 400', async () => {
    const admin = await createAdmin('admin-seed-bad');

    const res = await authed(request(app).post('/api/gacha/admin/seed'), admin).send({ banners: 'nope' });

    expect(res.status).toBe(400);
  });

  test('rejects overlapping banner windows with 400', async () => {
    const admin = await createAdmin('admin-seed-overlap');
    const a = definition('d');
    const b = { ...definition('e'), startsAt: '2031-01-15T00:00:00Z', endsAt: '2031-03-01T00:00:00Z' };

    const res = await authed(request(app).post('/api/gacha/admin/seed'), admin).send({ banners: [a, b] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/overlap/i);
  });
});
