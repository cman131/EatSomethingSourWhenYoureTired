const express = require('express');
const User = require('../models/User');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { validateMongoIdBody } = require('../middleware/validation');
const { getPublicGachaConfig } = require('../utils/gachaConfig');
const { getCurrentBanner, getNextBanner, seedBanners } = require('../utils/gachaBannerService');
const { claimFreePull, buyPull, getFreePullStatus, PullFailure } = require('../utils/gachaPullService');
const { redeemItem, RedemptionFailure } = require('../utils/gachaRedemptionService');
const { getClaimCounts } = require('../utils/gachaStatsService');

// The banner view is open to everyone, so this router is mounted without a mount-level
// authenticateToken. Each route that needs a member or an admin applies its own check.
const router = express.Router();

const MAX_SEED_BANNERS = 20;

const PULL_FAILURE_RESPONSES = {
  [PullFailure.NotAllowed]: { status: 403, message: 'Guests cannot use the gacha' },
  [PullFailure.NoBanner]: { status: 404, message: 'No banner is running right now' },
  [PullFailure.AlreadyClaimed]: { status: 409, message: 'You already claimed your free pull today' },
  [PullFailure.InsufficientBalance]: { status: 400, message: 'Insufficient points balance' },
};

const REDEMPTION_FAILURE_RESPONSES = {
  [RedemptionFailure.UserNotFound]: { status: 403, message: 'Guests cannot use the gacha' },
  [RedemptionFailure.ItemNotAvailable]: { status: 404, message: 'That item is not on the current banner' },
  [RedemptionFailure.AlreadyOwned]: { status: 409, message: 'You already own this item' },
  [RedemptionFailure.InsufficientTickets]: { status: 400, message: 'Not enough tickets' },
};

const asyncHandler = handler => (req, res, next) => handler(req, res, next).catch(next);

function requireMember(req, res, next) {
  if (req.user.isGuest === true) {
    return res.status(403).json({ success: false, message: 'Guests cannot use the gacha' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user.isAdmin) {
    return res.status(403).json({ success: false, message: 'Admin only' });
  }
  next();
}

function isSignedInMember(user) {
  return Boolean(user) && user.isGuest !== true;
}

function toItemResponse(item) {
  return {
    id: item._id,
    name: item.name,
    description: item.description,
    category: item.category,
    value: item.value,
    rarity: item.rarity,
    tier: item.tier ?? null,
    previewCss: item.previewCss ?? null,
  };
}

function toBannerResponse(banner, now) {
  return {
    id: banner._id,
    name: banner.name,
    startsAt: banner.startsAt,
    endsAt: banner.endsAt,
    timeRemainingMs: Math.max(banner.endsAt.getTime() - now.getTime(), 0),
    itemsByRarity: banner.itemsByRarity.map(({ rarity, items }) => ({
      rarity,
      items: items.map(toItemResponse),
    })),
  };
}

function toPullResponse(result) {
  return {
    item: toItemResponse(result.item),
    rarity: result.rarity,
    isDuplicate: result.isDuplicate,
    ticketsGranted: result.ticketsGranted,
    nextFreePullAt: result.nextFreePullAt,
  };
}

function toRedemptionResponse(result) {
  return {
    item: toItemResponse(result.item),
    rarity: result.rarity,
    ticketsSpent: result.ticketsSpent,
  };
}

function sendFailure(res, responses, result) {
  const { status, message } = responses[result.reason];
  const data = {};
  if (result.pointsNeeded !== undefined) {
    data.pointsNeeded = result.pointsNeeded;
  }
  if (result.shortfall !== undefined) {
    data.shortfall = result.shortfall;
  }
  return res.status(status).json({
    success: false,
    message,
    ...(Object.keys(data).length > 0 && { data }),
  });
}

async function loadBalances(userId) {
  const balances = await User.findById(userId).select('pointsBalance ticketBalance').lean();
  return {
    pointsBalance: balances?.pointsBalance ?? 0,
    ticketBalance: balances?.ticketBalance ?? 0,
  };
}

// GET /api/gacha/banner — open to visitors and guests; a signed-in member also gets their balances
// and free-pull status. With no running banner the pull options are left out (AC-3).
router.get('/banner', optionalAuth, asyncHandler(async (req, res) => {
  const now = new Date();
  const banner = await getCurrentBanner(now);
  const data = {
    banner: banner ? toBannerResponse(banner, now) : null,
    config: getPublicGachaConfig(),
  };

  if (!banner) {
    const next = await getNextBanner(now);
    data.nextBannerStartsAt = next ? next.startsAt : null;
  }

  if (isSignedInMember(req.user)) {
    Object.assign(data, await loadBalances(req.user._id));
    if (banner) {
      Object.assign(data, await getFreePullStatus(req.user._id, now));
    }
  }

  res.json({ success: true, data });
}));

// POST /api/gacha/pull/free
router.post('/pull/free', authenticateToken, requireMember, asyncHandler(async (req, res) => {
  const result = await claimFreePull(req.user._id);
  if (!result.pulled) {
    return sendFailure(res, PULL_FAILURE_RESPONSES, result);
  }
  res.json({ success: true, data: toPullResponse(result) });
}));

// POST /api/gacha/pull/paid
router.post('/pull/paid', authenticateToken, requireMember, asyncHandler(async (req, res) => {
  const result = await buyPull(req.user._id);
  if (!result.pulled) {
    return sendFailure(res, PULL_FAILURE_RESPONSES, result);
  }
  res.json({ success: true, data: toPullResponse(result) });
}));

// POST /api/gacha/redeem — body: { itemId }
router.post(
  '/redeem',
  authenticateToken,
  requireMember,
  validateMongoIdBody('itemId'),
  asyncHandler(async (req, res) => {
    const result = await redeemItem(req.user._id, req.body.itemId);
    if (!result.redeemed) {
      return sendFailure(res, REDEMPTION_FAILURE_RESPONSES, result);
    }
    res.json({ success: true, data: toRedemptionResponse(result) });
  })
);

// GET /api/gacha/admin/claims?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/admin/claims', authenticateToken, requireAdmin, asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  if (typeof from !== 'string' || typeof to !== 'string') {
    return res.status(400).json({ success: false, message: '`from` and `to` club days are required' });
  }

  try {
    const data = await getClaimCounts({ from, to });
    res.json({ success: true, data });
  } catch (err) {
    // The stats service rejects a malformed, inverted or oversized range with these two types.
    if (err instanceof TypeError || err instanceof RangeError) {
      return res.status(400).json({ success: false, message: err.message });
    }
    throw err;
  }
}));

function parseDate(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toBannerDefinition(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string') {
    return null;
  }
  const startsAt = parseDate(raw.startsAt);
  const endsAt = parseDate(raw.endsAt);
  if (!startsAt || !endsAt || (raw.items !== undefined && !Array.isArray(raw.items))) {
    return null;
  }
  return { ...raw, startsAt, endsAt };
}

function parseSeedBody(body) {
  const banners = body && body.banners;
  if (!Array.isArray(banners) || banners.length === 0 || banners.length > MAX_SEED_BANNERS) {
    return null;
  }
  const definitions = banners.map(toBannerDefinition);
  return definitions.every(Boolean) ? definitions : null;
}

function isSeedDataError(err) {
  return err.name === 'ValidationError' || /^Banner windows overlap/.test(err.message);
}

// POST /api/gacha/admin/seed — body: { banners: [{ name, startsAt, endsAt, items: [...] }] }
router.post('/admin/seed', authenticateToken, requireAdmin, asyncHandler(async (req, res) => {
  const definitions = parseSeedBody(req.body);
  if (!definitions) {
    return res.status(400).json({ success: false, message: 'Body must be { banners: [...] } with valid dates' });
  }

  try {
    const banners = await seedBanners(definitions);
    res.json({ success: true, data: { seeded: banners.map(banner => banner.name) } });
  } catch (err) {
    if (isSeedDataError(err)) {
      return res.status(400).json({ success: false, message: err.message });
    }
    throw err;
  }
}));

module.exports = router;
