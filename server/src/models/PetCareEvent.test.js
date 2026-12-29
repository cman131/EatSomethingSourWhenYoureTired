const mongoose = require('mongoose');
const PetCareEvent = require('./PetCareEvent');

const { CARE_EVENT_KINDS } = PetCareEvent;

beforeAll(async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test';
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  await mongoose.connection.close();
});

function eventFor(overrides = {}) {
  return {
    user: new mongoose.Types.ObjectId(),
    pet: new mongoose.Types.ObjectId(),
    kind: 'feed',
    ...overrides,
  };
}

describe('PetCareEvent kinds', () => {
  test.each(['feed', 'medicine', 'train_focus'])('accepts the %s kind', kind => {
    const error = new PetCareEvent(eventFor({ kind })).validateSync();

    expect(error).toBeUndefined();
  });

  test('exposes exactly the loggable kinds, without petting', () => {
    expect([...CARE_EVENT_KINDS]).toEqual(['feed', 'medicine', 'train_focus']);
  });

  test('rejects an unknown kind', () => {
    const error = new PetCareEvent(eventFor({ kind: 'pet' })).validateSync();

    expect(error.errors.kind).toBeDefined();
  });

  test('rejects a missing kind', () => {
    const error = new PetCareEvent(eventFor({ kind: undefined })).validateSync();

    expect(error.errors.kind).toBeDefined();
  });
});

describe('PetCareEvent schema', () => {
  test('requires an acting user and a pet', () => {
    const error = new PetCareEvent(eventFor({ user: undefined, pet: undefined })).validateSync();

    expect(error.errors.user).toBeDefined();
    expect(error.errors.pet).toBeDefined();
  });

  test('stamps createdAt on save', async () => {
    const event = await PetCareEvent.create(eventFor());

    expect(event.createdAt).toBeInstanceOf(Date);
    await PetCareEvent.deleteOne({ _id: event._id });
  });

  test('declares the indexes used for daily/weekly counts and per-user lookups', () => {
    const indexes = PetCareEvent.schema.indexes().map(([fields]) => fields);

    expect(indexes).toContainEqual({ createdAt: 1, kind: 1 });
    expect(indexes).toContainEqual({ user: 1, createdAt: -1 });
  });
});
