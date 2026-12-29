const mongoose = require('mongoose');
const { attachHistoryContext } = require('./pointsHistoryContext');

// The real Pet model ships in a later plan; a stand-in with the same name lets the lazy lookup resolve.
const Pet = mongoose.models.Pet || mongoose.model('Pet', new mongoose.Schema({ name: String }));

beforeAll(async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test';
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe('attachHistoryContext for pet spending', () => {
  test('labels a pet transaction with the pet name', async () => {
    const pet = await Pet.create({ name: 'test-ctx-Mochi' });
    try {
      const [result] = await attachHistoryContext([{ type: 'pet_food', amount: -5, metadata: { petId: pet._id } }]);

      expect(result.context).toEqual({ kind: 'pet', id: pet._id.toString(), label: 'test-ctx-Mochi', missing: false });
    } finally {
      await Pet.deleteOne({ _id: pet._id });
    }
  });

  test('flags a deleted pet as missing', async () => {
    const petId = new mongoose.Types.ObjectId();

    const [result] = await attachHistoryContext([{ type: 'pet_medicine', amount: -5, metadata: { petId } }]);

    expect(result.context).toEqual({ kind: 'pet', id: petId.toString(), label: null, missing: true });
  });
});
