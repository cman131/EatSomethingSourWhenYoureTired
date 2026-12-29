jest.mock('../models/PetCareEvent', () => ({ create: jest.fn() }));

const PetCareEvent = require('../models/PetCareEvent');
const { recordCareEvent } = require('./petCareEventLog');

const userId = 'user-1';
const petId = 'pet-1';

let consoleErrorSpy;

beforeEach(() => {
  PetCareEvent.create.mockReset();
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe('recordCareEvent', () => {
  test('writes one event with the acting user, pet and kind', async () => {
    PetCareEvent.create.mockResolvedValue({});

    await recordCareEvent(userId, petId, 'feed');

    expect(PetCareEvent.create).toHaveBeenCalledTimes(1);
    expect(PetCareEvent.create).toHaveBeenCalledWith({ user: userId, pet: petId, kind: 'feed' });
  });

  test('swallows a write error so the care action is not failed', async () => {
    PetCareEvent.create.mockRejectedValue(new Error('db down'));

    await expect(recordCareEvent(userId, petId, 'medicine')).resolves.toBeUndefined();
  });

  test('logs the failure with the user, pet and kind', async () => {
    const failure = new Error('db down');
    PetCareEvent.create.mockRejectedValue(failure);

    await recordCareEvent(userId, petId, 'train_focus');

    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    const [message, loggedError] = consoleErrorSpy.mock.calls[0];
    expect(message).toContain('train_focus');
    expect(message).toContain(userId);
    expect(message).toContain(petId);
    expect(loggedError).toBe(failure);
  });

  test('swallows a validation error for an unknown kind', async () => {
    PetCareEvent.create.mockRejectedValue(new Error('validation failed'));

    await expect(recordCareEvent(userId, petId, 'pet')).resolves.toBeUndefined();
  });
});
