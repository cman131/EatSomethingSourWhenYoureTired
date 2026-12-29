const mongoose = require('mongoose');
const User = require('./User');
const Pet = require('./Pet');
const { PET_SPECIES, PET_STATS, PET_NAME_MAX_LENGTH } = require('../utils/petConfig');

beforeAll(async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test';
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  await mongoose.connection.close();
});

let owner;

function petFor(user, overrides = {}) {
  return {
    owner: user._id,
    species: PET_SPECIES[0].id,
    name: 'Mochi',
    ...overrides,
  };
}

beforeEach(async () => {
  await User.deleteMany({ displayName: /^test-pet-model/ });
  owner = await User.create({
    displayName: 'test-pet-model-a',
    email: 'test-pet-model-a@example.com',
    password: 'password123',
    clubAffiliation: 'Charleston',
  });
});

afterEach(async () => {
  await Pet.deleteMany({ owner: owner._id });
  await User.deleteMany({ displayName: /^test-pet-model/ });
});

describe('Pet required fields', () => {
  test('accepts a pet with an owner, species and name', async () => {
    const pet = await Pet.create(petFor(owner));

    expect(pet._id).toBeDefined();
    expect(pet.species).toBe(PET_SPECIES[0].id);
    expect(pet.name).toBe('Mochi');
  });

  test.each(['owner', 'species', 'name'])('rejects a pet without %s', async (field) => {
    await expect(Pet.create(petFor(owner, { [field]: undefined }))).rejects.toThrow(/validation/i);
  });

  test('trims the name', async () => {
    const pet = await Pet.create(petFor(owner, { name: '  Mochi  ' }));

    expect(pet.name).toBe('Mochi');
  });

  test('rejects a name that is only whitespace', async () => {
    await expect(Pet.create(petFor(owner, { name: '   ' }))).rejects.toThrow(/validation/i);
  });
});

describe('Pet name length', () => {
  test('accepts a name of exactly the configured maximum length', async () => {
    const name = 'a'.repeat(PET_NAME_MAX_LENGTH);

    await expect(Pet.create(petFor(owner, { name }))).resolves.toBeDefined();
  });

  test('rejects a name longer than the configured maximum length', async () => {
    const name = 'a'.repeat(PET_NAME_MAX_LENGTH + 1);

    await expect(Pet.create(petFor(owner, { name }))).rejects.toThrow(/validation/i);
  });
});

describe('Pet species', () => {
  test.each(PET_SPECIES.map((species) => species.id))('accepts the configured species %s', async (id) => {
    await expect(Pet.create(petFor(owner, { species: id }))).resolves.toBeDefined();
  });

  test('rejects a species that is not in the config', async () => {
    await expect(Pet.create(petFor(owner, { species: 'dragon' }))).rejects.toThrow(/validation/i);
  });
});

describe('Pet defaults', () => {
  test('defaults every configured stat to zero', async () => {
    const pet = await Pet.create(petFor(owner));

    expect(PET_STATS.length).toBeGreaterThan(0);
    PET_STATS.forEach((stat) => {
      expect(pet.stats[stat.id]).toBe(0);
    });
  });

  test('stores only raw timestamps: lastFedAt and adoptedAt default to now, lastCuredAt to null', async () => {
    const before = Date.now();
    const pet = await Pet.create(petFor(owner));

    expect(pet.lastFedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(pet.adoptedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(pet.lastCuredAt).toBeNull();
  });

  test('has no stored condition field', () => {
    expect(Pet.schema.path('condition')).toBeUndefined();
  });

  test('starts with a null training focus, zero progress and no settled week', async () => {
    const pet = await Pet.create(petFor(owner));

    expect(pet.training.weekStart).toBeNull();
    expect(pet.training.focus).toBeNull();
    expect(pet.training.progress).toBe(0);
    expect(pet.training.settledThrough).toBeNull();
  });

  test('accepts a training focus that is a configured stat id', async () => {
    const pet = await Pet.create(petFor(owner, {
      training: { weekStart: new Date('2026-07-06T00:00:00Z'), focus: PET_STATS[0].id },
    }));

    expect(pet.training.focus).toBe(PET_STATS[0].id);
  });

  test('rejects a training focus that is not a configured stat id', async () => {
    await expect(
      Pet.create(petFor(owner, { training: { focus: 'charisma' } }))
    ).rejects.toThrow(/validation/i);
  });

  test('starts with no equipped accessories', async () => {
    const pet = await Pet.create(petFor(owner));

    expect(pet.equippedAccessories).toHaveLength(0);
  });
});

describe('Pet indexes and lifecycle', () => {
  test('declares the owner and createdAt index', () => {
    const indexes = Pet.schema.indexes().map(([fields]) => fields);

    expect(indexes).toContainEqual({ owner: 1, createdAt: 1 });
  });

  test('records createdAt and updatedAt timestamps', async () => {
    const pet = await Pet.create(petFor(owner));

    expect(pet.createdAt).toBeInstanceOf(Date);
    expect(pet.updatedAt).toBeInstanceOf(Date);
  });
});

describe('User.companionPet', () => {
  test('defaults to null', async () => {
    expect(owner.companionPet).toBeNull();
  });

  test('persists a reference to a pet', async () => {
    const pet = await Pet.create(petFor(owner));
    owner.companionPet = pet._id;
    await owner.save();

    const reloaded = await User.findById(owner._id);
    expect(reloaded.companionPet.toString()).toBe(pet._id.toString());
  });
});
