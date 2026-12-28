const mongoose = require('mongoose');

// A banner is a named, dated set of gacha-exclusive items. It stores only its own window; the
// length and cadence of banners is a content decision made when each one is seeded, never assumed
// here. Item rarity lives on the ShopItem so an item keeps one rarity across every banner it is on.
const gachaBannerSchema = new mongoose.Schema({
  // Stable identity for idempotent seeding.
  name: { type: String, required: true, trim: true, unique: true },
  startsAt: { type: Date, required: true },
  // Exclusive: the banner is closed at this instant, matching ShopItem availableUntil.
  endsAt: { type: Date, required: true },
  // ShopItem ids, all with acquisition 'gacha'.
  items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem' }],
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

gachaBannerSchema.index({ startsAt: 1, endsAt: 1 });

gachaBannerSchema.pre('validate', function validateWindow(next) {
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate('endsAt', 'endsAt must be after startsAt');
  }
  next();
});

module.exports = mongoose.model('GachaBanner', gachaBannerSchema);
