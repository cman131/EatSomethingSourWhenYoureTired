const PetCareEvent = require('../models/PetCareEvent');

// The care action has already committed by the time this runs, so a failed log write is reported
// to the console rather than surfaced to the player as a failed action.
async function recordCareEvent(userId, petId, kind) {
  try {
    await PetCareEvent.create({ user: userId, pet: petId, kind });
  } catch (err) {
    console.error(`Failed to record ${kind} care event for user ${userId}, pet ${petId}:`, err);
  }
}

module.exports = { recordCareEvent };
