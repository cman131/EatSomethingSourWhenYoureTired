const mongoose = require('mongoose');

// Petting is free and client-only, so it is deliberately not a loggable kind.
const CARE_EVENT_KINDS = Object.freeze(['feed', 'medicine', 'train_focus']);

// Append-only log of care actions. A pet only holds its latest care state, so this is the only
// record of how many actions members took per day and week.
const petCareEventSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  pet: { type: mongoose.Schema.Types.ObjectId, ref: 'Pet', required: true },
  kind: { type: String, enum: CARE_EVENT_KINDS, required: true },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

// Backs the per-day / per-week care-count aggregation for maintainers.
petCareEventSchema.index({ createdAt: 1, kind: 1 });
// Backs per-member lookups, and lets the stats read exclude guests by acting user.
petCareEventSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('PetCareEvent', petCareEventSchema);
module.exports.CARE_EVENT_KINDS = CARE_EVENT_KINDS;
