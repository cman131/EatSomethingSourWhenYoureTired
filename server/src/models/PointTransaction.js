const mongoose = require('mongoose');

const POINT_TRANSACTION_TYPES = [
  'game_played',       // retirement pending — run a one-time migration to confirm no active user holds this type before removing
  'game_placement_1',
  'game_placement_2',
  'game_placement_3',
  'game_placement_4',
  'game_submitted',
  'game_verified',
  'game_points_reversal', // negates a game_placement_*/game_submitted/game_verified row when a verified game is deleted
  'tournament_participated',
  'tournament_placement_1',
  'tournament_placement_2',
  'tournament_placement_3',
  'tournament_placement_4',
  'ranked_league_qualified',
  'ranked_league_placement_1',
  'ranked_league_placement_2',
  'ranked_league_placement_3',
  'shop_purchase',
  'gacha_pull',        // paid banner pull; metadata.bannerId is the banner, metadata.itemId the item pulled
  'pet_purchase',      // adoption of a pet; metadata.petId is the adopted pet
  'pet_food',          // food bought for a pet; metadata.petId is the pet fed
  'pet_medicine',      // medicine bought for a pet; metadata.petId is the pet cured
  'admin_adjustment',
  'quiz_completed',
  'weekly_streak_bonus',
];

const pointTransactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: POINT_TRANSACTION_TYPES,
    required: true,
  },
  amount: {
    type: Number,
    required: true,
  },
  // Mongoose strict mode silently drops undeclared keys, so any new metadata key must be declared here.
  metadata: {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', default: null },
    gameId: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', default: null },
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', default: null },
    leagueId: { type: mongoose.Schema.Types.ObjectId, ref: 'RankedLeague', default: null },
    bannerId: { type: mongoose.Schema.Types.ObjectId, ref: 'GachaBanner', default: null },
    petId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pet', default: null },
    placement: { type: Number, default: null },
    groupKey: { type: String, default: null },
    // Set only on a game_points_reversal row: the original transaction it negates.
    reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'PointTransaction', default: null },
    // Set only on a game_points_reversal row: the game it was for, kept separate from `gameId` so
    // reversal rows (which share one type value) don't collide with the per-game unique index below
    // — a user can have several original transactions, and so several reversals, for the same game.
    reversedGameId: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', default: null },
    adjustedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, default: null },
    quizId: { type: String, default: null },
    weekStart: { type: Date, default: null },
  },
}, {
  timestamps: true,
});

pointTransactionSchema.index({ user: 1, createdAt: -1 });
pointTransactionSchema.index({ 'metadata.groupKey': 1, createdAt: -1 });

// Backs the once-per-source awards: a repeated or concurrent trigger hits a duplicate-key error instead of paying twice.
// Partial because these ids default to null on every other transaction.
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.tournamentId': 1 },
  { unique: true, partialFilterExpression: { 'metadata.tournamentId': { $type: 'objectId' } } }
);
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.leagueId': 1 },
  { unique: true, partialFilterExpression: { 'metadata.leagueId': { $type: 'objectId' } } }
);
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.gameId': 1 },
  { unique: true, partialFilterExpression: { 'metadata.gameId': { $type: 'objectId' } } }
);
// Backs idempotent reversal: at most one reversal row per original transaction, keyed on the
// transaction being reversed rather than the game, since a user can have several transactions
// (placement, submitted, verified) for the same game.
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.reversalOf': 1 },
  { unique: true, partialFilterExpression: { 'metadata.reversalOf': { $type: 'objectId' } } }
);
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.quizId': 1 },
  { unique: true, partialFilterExpression: { 'metadata.quizId': { $type: 'string' } } }
);
pointTransactionSchema.index(
  { user: 1, type: 1, 'metadata.weekStart': 1 },
  { unique: true, partialFilterExpression: { 'metadata.weekStart': { $type: 'date' } } }
);

module.exports = mongoose.model('PointTransaction', pointTransactionSchema);
module.exports.POINT_TRANSACTION_TYPES = POINT_TRANSACTION_TYPES;
