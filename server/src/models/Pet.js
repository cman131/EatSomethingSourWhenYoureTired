const mongoose = require('mongoose');
const {
  PET_SPECIES,
  PET_STATS,
  PET_NAME_MAX_LENGTH,
} = require('../utils/petConfig');

const STAT_IDS = PET_STATS.map((stat) => stat.id);

// One zero-defaulted numeric field per configured stat, so adding a stat to petConfig needs no
// schema change.
const statFields = Object.fromEntries(
  STAT_IDS.map((id) => [id, { type: Number, default: 0, min: 0 }])
);

// A pet's condition (fed, hungry, sad, ill) is never stored. Only the raw timestamps below are
// persisted and condition is derived on read from the thresholds in petConfig, because the project
// has no background jobs that could age a stored field (see .claude/rules/context.md).
//
// There is deliberately no delete path for pets: they are permanent once adopted.
const petSchema = new mongoose.Schema({
  // Indexed via the compound { owner, createdAt } index below, whose prefix covers owner lookups.
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  species: {
    type: String,
    enum: PET_SPECIES.map((species) => species.id),
    required: true,
  },
  name: {
    type: String,
    required: [true, 'Pet name is required'],
    trim: true,
    maxlength: PET_NAME_MAX_LENGTH,
  },
  lastFedAt: { type: Date, default: Date.now },
  // Set when medicine is given; null until the pet has ever been cured.
  lastCuredAt: { type: Date, default: null },
  adoptedAt: { type: Date, default: Date.now },
  stats: { ...statFields },
  // Weekly training focus. `weekStart` is the Monday 00:00 UTC (see utils/weekWindow.js) that the
  // focus and progress apply to; `settledThrough` is the last week whose stat gain has been applied.
  training: {
    weekStart: { type: Date, default: null },
    focus: { type: String, enum: [...STAT_IDS, null], default: null },
    progress: { type: Number, default: 0, min: 0 },
    settledThrough: { type: Date, default: null },
  },
  // Reserved: populated by the accessory equip API.
  equippedAccessories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem' }],
}, { timestamps: true });

petSchema.index({ owner: 1, createdAt: 1 });

module.exports = mongoose.model('Pet', petSchema);
