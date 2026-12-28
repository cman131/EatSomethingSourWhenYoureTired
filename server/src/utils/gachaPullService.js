const User = require('../models/User');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const { PAID_PULL_COST } = require('./gachaConfig');
const { getCurrentBanner } = require('./gachaBannerService');
const { getClubDayKey, getNextClubMidnight } = require('./clubDay');
const gachaService = require('./gachaService');

const DUPLICATE_KEY_ERROR = 11000;

const PullFailure = {
  NotAllowed: 'not_allowed',
  NoBanner: 'no_banner',
  AlreadyClaimed: 'already_claimed',
  InsufficientBalance: 'insufficient_balance',
};

const failure = (reason, extra = {}) => ({ pulled: false, reason, ...extra });

async function isEligibleMember(userId) {
  const user = await User.findById(userId).select('isGuest').lean();
  return Boolean(user) && user.isGuest !== true;
}

async function hasClaimedFreePull(userId, claimDay) {
  return Boolean(await GachaPull.exists({ user: userId, claimDay }));
}

// A member who has not claimed today can claim now; otherwise the next club day starts it again.
async function findNextFreePullAt(userId, now) {
  const claimed = await hasClaimedFreePull(userId, getClubDayKey(now));
  return claimed ? getNextClubMidnight(now) : now;
}

// Whether the member can still claim today's free pull, and when the next one opens.
async function getFreePullStatus(userId, now = new Date()) {
  const claimed = await hasClaimedFreePull(userId, getClubDayKey(now));
  return {
    freePullAvailable: !claimed,
    nextFreePullAt: claimed ? getNextClubMidnight(now) : now,
  };
}

function pullLogFields({ userId, banner, source, rolled }) {
  return {
    user: userId,
    banner: banner._id,
    source,
    item: rolled.item._id,
    rarity: rolled.rarity,
  };
}

// The log row is written before the grant (so a free claim is atomically reserved), which means the
// duplicate/ticket outcome is filled in afterwards. The member already holds the result by then, so
// a failed update is logged rather than reported as a failed pull.
async function recordGrantOutcome(pull, granted) {
  try {
    await GachaPull.updateOne(
      { _id: pull._id },
      { isDuplicate: granted.isDuplicate, ticketsGranted: granted.ticketsGranted }
    );
  } catch (err) {
    console.error(`Failed to record grant outcome on gacha pull ${pull._id}:`, err);
  }
}

async function removePullLog(pull) {
  if (!pull) {
    return;
  }
  try {
    await GachaPull.deleteOne({ _id: pull._id });
  } catch (err) {
    console.error(`Failed to remove partial gacha pull ${pull._id}:`, err);
  }
}

// Inserting the log first lets the unique (user, claimDay) index reject a repeat or concurrent
// claim before anything is granted. If the grant then fails, the row is removed so the member can
// retry the same day.
async function claimFreePull(userId, now = new Date()) {
  if (!(await isEligibleMember(userId))) {
    return failure(PullFailure.NotAllowed);
  }

  const banner = await getCurrentBanner(now);
  if (!banner) {
    return failure(PullFailure.NoBanner);
  }

  const rolled = gachaService.rollPull(banner);
  const claimDay = getClubDayKey(now);

  let pull;
  try {
    pull = await GachaPull.create({
      ...pullLogFields({ userId, banner, source: 'free', rolled }),
      claimDay,
    });
  } catch (err) {
    if (err.code === DUPLICATE_KEY_ERROR) {
      return failure(PullFailure.AlreadyClaimed);
    }
    throw err;
  }

  let granted;
  try {
    granted = await gachaService.grantPullResult(userId, banner, rolled.item);
  } catch (err) {
    await removePullLog(pull);
    throw err;
  }

  await recordGrantOutcome(pull, granted);
  return { pulled: true, ...granted, nextFreePullAt: getNextClubMidnight(now) };
}

// One conditional update, so concurrent pulls cannot overspend the balance.
function debitPoints(userId, cost) {
  return User.findOneAndUpdate(
    { _id: userId, isGuest: { $ne: true }, pointsBalance: { $gte: cost } },
    { $inc: { pointsBalance: -cost } },
    { projection: { _id: 1 } }
  );
}

async function refundPoints(userId, cost) {
  try {
    await User.updateOne({ _id: userId }, { $inc: { pointsBalance: cost } });
  } catch (err) {
    console.error(`Point ledger drift: failed to refund ${cost} points to user ${userId}:`, err);
  }
}

async function removeLedgerRow(transaction) {
  if (!transaction) {
    return;
  }
  try {
    await PointTransaction.deleteOne({ _id: transaction._id });
  } catch (err) {
    console.error(`Failed to remove partial gacha_pull ledger row ${transaction._id}:`, err);
  }
}

// Only runs after the guarded debit matched nothing, to report how short the member was.
async function diagnoseDebitFailure(userId, cost) {
  const user = await User.findById(userId).select('isGuest pointsBalance').lean();
  if (!user || user.isGuest === true) {
    return failure(PullFailure.NotAllowed);
  }
  return failure(PullFailure.InsufficientBalance, {
    pointsNeeded: Math.max(cost - user.pointsBalance, 0),
  });
}

function recordPaidPullInLedger(userId, banner, item, cost) {
  return PointTransaction.create({
    user: userId,
    type: 'gacha_pull',
    amount: -cost,
    metadata: { bannerId: banner._id, itemId: item._id },
  });
}

// Debits first with a guard, then writes the ledger row, the log and the grant. Unlike the shop, a
// pull is not complete until its result is stored, so any failure after the debit undoes the debit
// and removes the partial rows (a failed pull costs nothing).
async function buyPull(userId, now = new Date()) {
  if (!(await isEligibleMember(userId))) {
    return failure(PullFailure.NotAllowed);
  }

  const banner = await getCurrentBanner(now);
  if (!banner) {
    return failure(PullFailure.NoBanner);
  }

  const rolled = gachaService.rollPull(banner);
  const cost = PAID_PULL_COST;

  if (!(await debitPoints(userId, cost))) {
    return diagnoseDebitFailure(userId, cost);
  }

  let transaction;
  let pull;
  let granted;
  try {
    transaction = await recordPaidPullInLedger(userId, banner, rolled.item, cost);
    pull = await GachaPull.create({
      ...pullLogFields({ userId, banner, source: 'paid', rolled }),
      pointsSpent: cost,
    });
    granted = await gachaService.grantPullResult(userId, banner, rolled.item);
  } catch (err) {
    await removePullLog(pull);
    await removeLedgerRow(transaction);
    await refundPoints(userId, cost);
    throw err;
  }

  await recordGrantOutcome(pull, granted);
  return { pulled: true, ...granted, nextFreePullAt: await findNextFreePullAt(userId, now) };
}

module.exports = {
  PullFailure,
  claimFreePull,
  buyPull,
  getFreePullStatus,
};
