const mongoose = require('mongoose');
const User = require('./User');
const GachaPull = require('./GachaPull');

beforeAll(async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test';
  await mongoose.connect(mongoUri);
  await GachaPull.init(); // the partial unique index must exist before the dedupe tests run
});

afterAll(async () => {
  await mongoose.connection.close();
});

let userA;
let userB;
const bannerId = new mongoose.Types.ObjectId();
const itemId = new mongoose.Types.ObjectId();

function pullFor(user, overrides = {}) {
  return {
    user: user._id,
    banner: bannerId,
    source: 'free',
    item: itemId,
    rarity: 'common',
    claimDay: '2026-07-01',
    ...overrides,
  };
}

beforeEach(async () => {
  await User.deleteMany({ displayName: /^test-gp-model/ });
  userA = await User.create({
    displayName: 'test-gp-model-a',
    email: 'test-gp-model-a@example.com',
    password: 'password123',
    clubAffiliation: 'Charleston',
  });
  userB = await User.create({
    displayName: 'test-gp-model-b',
    email: 'test-gp-model-b@example.com',
    password: 'password123',
    clubAffiliation: 'Charleston',
  });
});

afterEach(async () => {
  await GachaPull.deleteMany({ user: { $in: [userA._id, userB._id] } });
});

describe('GachaPull free pull uniqueness', () => {
  test('rejects a second free pull for the same user and claimDay', async () => {
    await GachaPull.create(pullFor(userA));

    await expect(GachaPull.create(pullFor(userA))).rejects.toThrow(/duplicate key/i);
  });

  test('allows the same user to claim on a different day', async () => {
    await GachaPull.create(pullFor(userA, { claimDay: '2026-07-01' }));

    await expect(GachaPull.create(pullFor(userA, { claimDay: '2026-07-02' }))).resolves.toBeDefined();
  });

  test('allows a different user to claim on the same day', async () => {
    await GachaPull.create(pullFor(userA));

    await expect(GachaPull.create(pullFor(userB))).resolves.toBeDefined();
  });

  test('does not restrict paid or ticket pulls on the same day', async () => {
    await GachaPull.create(pullFor(userA));
    await GachaPull.create(pullFor(userA, { source: 'paid', claimDay: undefined, pointsSpent: 25 }));
    await GachaPull.create(pullFor(userA, { source: 'paid', claimDay: undefined, pointsSpent: 25 }));
    await GachaPull.create(pullFor(userA, { source: 'ticket', claimDay: undefined, ticketsSpent: 5 }));
    await GachaPull.create(pullFor(userA, { source: 'ticket', claimDay: undefined, ticketsSpent: 5 }));

    const count = await GachaPull.countDocuments({ user: userA._id });
    expect(count).toBe(5);
  });
});

describe('GachaPull schema', () => {
  test('does not require claimDay for paid or ticket rows', async () => {
    const paid = await GachaPull.create(pullFor(userA, { source: 'paid', claimDay: undefined }));
    const ticket = await GachaPull.create(pullFor(userA, { source: 'ticket', claimDay: undefined }));

    expect(paid.claimDay).toBeUndefined();
    expect(ticket.claimDay).toBeUndefined();
  });

  test('defaults isDuplicate to false and the amounts to zero', async () => {
    const pull = await GachaPull.create(pullFor(userA));

    expect(pull.isDuplicate).toBe(false);
    expect(pull.ticketsGranted).toBe(0);
    expect(pull.ticketsSpent).toBe(0);
    expect(pull.pointsSpent).toBe(0);
  });

  test('rejects an unknown source', async () => {
    await expect(GachaPull.create(pullFor(userA, { source: 'gift' }))).rejects.toThrow(/validation/i);
  });

  test('rejects a free pull without a claimDay', async () => {
    await expect(GachaPull.create(pullFor(userA, { claimDay: undefined }))).rejects.toThrow(/claimDay/);
  });

  test('rejects a claimDay on a non-free pull', async () => {
    await expect(
      GachaPull.create(pullFor(userA, { source: 'paid', claimDay: '2026-07-01' }))
    ).rejects.toThrow(/claimDay/);
  });

  test('declares the source and claimDay index used by claim-count aggregation', () => {
    const indexes = GachaPull.schema.indexes().map(([fields]) => fields);

    expect(indexes).toContainEqual({ source: 1, claimDay: 1 });
  });
});
