const User = require('../models/User');
const GachaPull = require('../models/GachaPull');
const { TICKET_REDEMPTION_COST_BY_RARITY } = require('./gachaConfig');
const { getCurrentBanner } = require('./gachaBannerService');

const RedemptionFailure = {
  UserNotFound: 'user_not_found',
  ItemNotAvailable: 'item_not_available',
  AlreadyOwned: 'already_owned',
  InsufficientTickets: 'insufficient_tickets',
};

function findBannerItem(banner, itemId) {
  const wanted = String(itemId);
  for (const { items } of banner.itemsByRarity) {
    const match = items.find(item => String(item._id) === wanted);
    if (match) {
      return match;
    }
  }
  return null;
}

// Spends the tickets and grants the item in one conditional update, so concurrent requests cannot
// overspend the balance or redeem the same item twice. Guests never match.
function debitTicketsAndGrantItem(userId, item, cost, source) {
  return User.findOneAndUpdate(
    {
      _id: userId,
      isGuest: { $ne: true },
      ticketBalance: { $gte: cost },
      'purchasedItems.item': { $ne: item._id },
    },
    {
      $inc: { ticketBalance: -cost },
      $push: { purchasedItems: { item: item._id, source } },
    },
    { projection: { _id: 1 } }
  );
}

// Only runs after the guarded update matched nothing, to report which guard failed.
async function diagnoseRedemptionFailure(userId, item, cost) {
  const user = await User.findById(userId).select('isGuest ticketBalance purchasedItems');
  if (!user || user.isGuest) {
    return { reason: RedemptionFailure.UserNotFound };
  }

  const alreadyOwns = user.purchasedItems.some(p => String(p.item) === String(item._id));
  if (alreadyOwns) {
    return { reason: RedemptionFailure.AlreadyOwned };
  }

  return { reason: RedemptionFailure.InsufficientTickets, shortfall: cost - user.ticketBalance };
}

// The redemption has already committed by the time this runs, so a failed history insert is logged
// rather than reported to the player as a failed redemption.
async function recordRedemption(userId, banner, item, cost) {
  try {
    await GachaPull.create({
      user: userId,
      banner: banner._id,
      source: 'ticket',
      item: item._id,
      rarity: item.rarity,
      ticketsSpent: cost,
    });
  } catch (err) {
    console.error(`Failed to record ticket GachaPull for user ${userId}, item ${item._id}:`, err);
  }
}

// Lets a member spend tickets to choose an unowned item on the banner running at `now`. Returns
// `{ redeemed: true, item, rarity, ticketsSpent }` or `{ redeemed: false, reason, shortfall? }`
// with a RedemptionFailure reason. Items off the current banner (ended, upcoming or none running)
// are ItemNotAvailable, and guests are UserNotFound. Unspent tickets are never touched by a banner
// change, so they carry over.
async function redeemItem(userId, itemId, now = new Date()) {
  const banner = await getCurrentBanner(now);
  const item = banner && findBannerItem(banner, itemId);
  if (!item) {
    return { redeemed: false, reason: RedemptionFailure.ItemNotAvailable };
  }

  const cost = TICKET_REDEMPTION_COST_BY_RARITY[item.rarity];
  const source = { kind: 'gacha', refId: banner._id, label: banner.name };
  const updated = await debitTicketsAndGrantItem(userId, item, cost, source);
  if (!updated) {
    return { redeemed: false, ...(await diagnoseRedemptionFailure(userId, item, cost)) };
  }

  await recordRedemption(userId, banner, item, cost);
  return { redeemed: true, item, rarity: item.rarity, ticketsSpent: cost };
}

module.exports = {
  RedemptionFailure,
  redeemItem,
};
