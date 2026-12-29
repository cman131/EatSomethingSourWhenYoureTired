// Single source of truth for the pet companion economy: species and prices, feed and medicine
// cost, condition thresholds, stats and training. The server (pet model/derivation/services) and
// the client (via the read-only config route added with the pet API routes) read from this file
// so a pet's condition and price can never differ between screens (see pointsConfig.js for the
// same pattern applied to point awards).
//
// PLACEHOLDER VALUES: the PRD leaves OQ-1 (prices / size of the points sink), OQ-2 (species list
// and art ownership), OQ-3 (pet cap), OQ-4 (stats, weekly gain, maximum) and OQ-7 (exact day
// counts) open for Product. Everything marked PLACEHOLDER below is a stand-in to be tuned; change
// it here and nowhere else.

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// PLACEHOLDER (OQ-2, OQ-1): launch species and their adoption price in points.
const PET_SPECIES = Object.freeze([
  Object.freeze({ id: 'cat', name: 'Cat', price: 100 }),
  Object.freeze({ id: 'dog', name: 'Dog', price: 100 }),
  Object.freeze({ id: 'rabbit', name: 'Rabbit', price: 100 }),
  Object.freeze({ id: 'tanuki', name: 'Tanuki', price: 100 }),
  Object.freeze({ id: 'crane', name: 'Crane', price: 100 }),
  Object.freeze({ id: 'koi', name: 'Koi', price: 100 }),
]);

// PLACEHOLDER (OQ-1): points spent per feeding and per dose of medicine.
const PET_FEED_COST = 2;
const PET_MEDICINE_COST = 10;

// Time since last fed before a pet shows each condition. PRD starting point: hungry within about
// a day, sad after four to five days, ill after about eight days. PLACEHOLDER (OQ-7).
const HUNGRY_AFTER_MS = 1 * MS_PER_DAY;
const SAD_AFTER_MS = 4.5 * MS_PER_DAY;
const ILL_AFTER_MS = 8 * MS_PER_DAY;

// PLACEHOLDER (OQ-4): trainable stats. Ids are persisted; labels are display text.
const PET_STATS = Object.freeze([
  Object.freeze({ id: 'focus', label: 'Focus' }),
  Object.freeze({ id: 'luck', label: 'Luck' }),
  Object.freeze({ id: 'speed', label: 'Speed' }),
  Object.freeze({ id: 'memory', label: 'Memory' }),
]);

// PLACEHOLDER (OQ-4): progress earned per day of training, and the stat increase granted at the
// end of each training week.
const DAILY_TRAINING_PROGRESS = 1;
const WEEKLY_STAT_GAIN = 1;

// PLACEHOLDER (OQ-3): maximum pets one member can own; null means no cap.
const MAX_PETS_PER_MEMBER = null;

const PET_NAME_MAX_LENGTH = 24;

// Client-safe subset returned by the config route. Returns fresh copies so a caller cannot mutate
// the frozen source values.
function getPublicPetConfig() {
  return {
    species: PET_SPECIES.map((species) => ({ ...species })),
    feedCost: PET_FEED_COST,
    medicineCost: PET_MEDICINE_COST,
    hungryAfterMs: HUNGRY_AFTER_MS,
    sadAfterMs: SAD_AFTER_MS,
    illAfterMs: ILL_AFTER_MS,
    stats: PET_STATS.map((stat) => ({ ...stat })),
    dailyTrainingProgress: DAILY_TRAINING_PROGRESS,
    weeklyStatGain: WEEKLY_STAT_GAIN,
    maxPetsPerMember: MAX_PETS_PER_MEMBER,
    nameMaxLength: PET_NAME_MAX_LENGTH,
  };
}

module.exports = {
  PET_SPECIES,
  PET_FEED_COST,
  PET_MEDICINE_COST,
  HUNGRY_AFTER_MS,
  SAD_AFTER_MS,
  ILL_AFTER_MS,
  PET_STATS,
  DAILY_TRAINING_PROGRESS,
  WEEKLY_STAT_GAIN,
  MAX_PETS_PER_MEMBER,
  PET_NAME_MAX_LENGTH,
  getPublicPetConfig,
};
