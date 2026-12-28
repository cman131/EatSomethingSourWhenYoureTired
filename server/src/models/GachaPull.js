const mongoose = require('mongoose');
const { RARITIES } = require('../utils/gachaConfig');

const PULL_SOURCES = Object.freeze(['free', 'paid', 'ticket']);

const gachaPullSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  banner: { type: mongoose.Schema.Types.ObjectId, ref: 'GachaBanner', required: true },
  source: { type: String, enum: PULL_SOURCES, required: true },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', required: true },
  rarity: { type: String, enum: RARITIES, required: true },
  isDuplicate: { type: Boolean, default: false },
  ticketsGranted: { type: Number, default: 0, min: 0 },
  ticketsSpent: { type: Number, default: 0, min: 0 },
  pointsSpent: { type: Number, default: 0, min: 0 },
  // Club-day key (YYYY-MM-DD, see utils/clubDay.js). Set only on free pulls: the claim doubles as
  // the club's visit measure, and the unique index below makes one claim per day a database guarantee.
  claimDay: {
    type: String,
    default: undefined,
    required() {
      return this.source === 'free';
    },
    validate: {
      validator(value) {
        return this.source === 'free';
      },
      message: 'claimDay must be absent on paid and ticket pulls',
    },
  },
}, { timestamps: true });

// A repeated or concurrent free claim hits a duplicate-key error instead of granting a second pull.
// Partial because claimDay is absent on paid and ticket pulls, which are unrestricted.
gachaPullSchema.index(
  { user: 1, claimDay: 1 },
  { unique: true, partialFilterExpression: { claimDay: { $type: 'string' } } }
);
// Backs the per-day / per-week claim-count aggregation for maintainers.
gachaPullSchema.index({ source: 1, claimDay: 1 });

module.exports = mongoose.model('GachaPull', gachaPullSchema);
module.exports.PULL_SOURCES = PULL_SOURCES;
