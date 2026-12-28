const User = require('../models/User');
const { RARITY_ODDS, DUPLICATE_TICKETS_BY_RARITY } = require('./gachaConfig');

const GRANT_REJECTED = 'grant_rejected';

function grantRejected(userId) {
  const err = new Error(`Gacha grant rejected for user ${userId}: unknown user or guest account`);
  err.code = GRANT_REJECTED;
  return err;
}

// Rarities that have at least one item on the banner, each with its configured odds as the weight.
function weightedRarityPools(banner) {
  return banner.itemsByRarity
    .filter(({ items }) => items.length > 0)
    .map(({ rarity, items }) => ({ rarity, items, weight: RARITY_ODDS[rarity] }));
}

// Walks the cumulative weights, so a rarity with no items drops out and the rest keep their
// relative odds (a proportional reroll).
function pickPool(pools, rng) {
  const total = pools.reduce((sum, pool) => sum + pool.weight, 0);
  const target = rng() * total;

  let cumulative = 0;
  for (const pool of pools) {
    cumulative += pool.weight;
    if (target < cumulative) {
      return pool;
    }
  }
  return pools[pools.length - 1];
}

// Picks a rarity by the published odds, then a uniformly random item of that rarity. `banner` is
// the shape getCurrentBanner returns (items grouped by rarity). The RNG is injected for tests.
function rollPull(banner, rng = Math.random) {
  const pools = weightedRarityPools(banner);
  if (pools.length === 0) {
    throw new Error(`Banner "${banner.name}" has no items to roll`);
  }

  const { rarity, items } = pickPool(pools, rng);
  const item = items[Math.floor(rng() * items.length)];
  return { rarity, item };
}

// A repeat grant matches nothing, which is what lets the caller tell "new" from "already owned".
function pushOwnership(userId, item, source) {
  return User.findOneAndUpdate(
    { _id: userId, isGuest: { $ne: true }, 'purchasedItems.item': { $ne: item._id } },
    { $push: { purchasedItems: { item: item._id, source } } },
    { projection: { _id: 1 } }
  );
}

// Only matches a non-guest who owns the item, so tickets are never granted for a failed push on a
// guest or a missing user.
function creditDuplicateTickets(userId, item, tickets) {
  return User.findOneAndUpdate(
    { _id: userId, isGuest: { $ne: true }, 'purchasedItems.item': item._id },
    { $inc: { ticketBalance: tickets } },
    { projection: { _id: 1 } }
  );
}

// Grants the item if the user does not own it, otherwise tickets for the item's rarity. Each branch
// is one conditional update, so concurrent grants of one item yield exactly one ownership and the
// rest become ticket grants. Rejects guests and unknown users with code 'grant_rejected'.
async function grantItemOrTickets(userId, item, source) {
  if (await pushOwnership(userId, item, source)) {
    return { isDuplicate: false, ticketsGranted: 0 };
  }

  const ticketsGranted = DUPLICATE_TICKETS_BY_RARITY[item.rarity];
  if (await creditDuplicateTickets(userId, item, ticketsGranted)) {
    return { isDuplicate: true, ticketsGranted };
  }

  throw grantRejected(userId);
}

async function grantPullResult(userId, banner, item) {
  const source = { kind: 'gacha', refId: banner._id, label: banner.name };
  const { isDuplicate, ticketsGranted } = await grantItemOrTickets(userId, item, source);
  return { item, rarity: item.rarity, isDuplicate, ticketsGranted };
}

module.exports = {
  GRANT_REJECTED,
  rollPull,
  grantPullResult,
  grantItemOrTickets,
};
