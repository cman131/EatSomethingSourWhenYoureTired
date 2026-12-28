// Maintainer-facing claim counts: how many distinct members claimed the free gacha pull each club
// day and each week. The claim log is the club's only per-day visit measure (see models/GachaPull.js).
const GachaPull = require('../models/GachaPull');
const { getWeekStart } = require('./weekWindow');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
// Bounds the scan so a maintainer view cannot sweep an arbitrarily large log.
const MAX_RANGE_DAYS = 92;
const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// A club-day key is a calendar date with no time zone, so day arithmetic is done at UTC midnight.
function dayKeyToUtcMs(dayKey) {
  if (typeof dayKey !== 'string' || !DAY_KEY_PATTERN.test(dayKey)) {
    throw new TypeError(`Expected a YYYY-MM-DD club day key, received ${String(dayKey)}`);
  }
  const ms = Date.parse(`${dayKey}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== dayKey) {
    throw new TypeError(`Not a real calendar date: ${dayKey}`);
  }
  return ms;
}

function utcMsToDayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function listDayKeys(fromMs, toMs) {
  const keys = [];
  for (let ms = fromMs; ms <= toMs; ms += MS_PER_DAY) {
    keys.push(utcMsToDayKey(ms));
  }
  return keys;
}

function resolveRange({ from, to }) {
  const fromMs = dayKeyToUtcMs(from);
  const toMs = dayKeyToUtcMs(to);
  if (toMs < fromMs) {
    throw new RangeError('`from` must not be after `to`');
  }
  const days = (toMs - fromMs) / MS_PER_DAY + 1;
  if (days > MAX_RANGE_DAYS) {
    throw new RangeError(`Range spans ${days} days; the maximum is ${MAX_RANGE_DAYS}`);
  }
  return { fromMs, toMs };
}

// Free-pull claims in range, one row per (member, day). Guests are filtered out through the user
// join instead of trusting that they cannot claim (AC-25).
async function loadMemberClaims(from, to) {
  return GachaPull.aggregate([
    { $match: { source: 'free', claimDay: { $gte: from, $lte: to } } },
    { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'claimer' } },
    { $match: { claimer: { $elemMatch: { isGuest: { $ne: true } } } } },
    { $project: { _id: 0, user: 1, claimDay: 1 } },
  ]);
}

function countDaily(dayKeys, claims) {
  const claimers = new Map(dayKeys.map(day => [day, new Set()]));
  for (const { user, claimDay } of claims) {
    claimers.get(claimDay).add(user.toString());
  }
  return dayKeys.map(day => ({ day, claimers: claimers.get(day).size }));
}

function countWeekly(dayKeys, claims) {
  const claimersByWeek = new Map();
  for (const day of dayKeys) {
    claimersByWeek.set(getWeekStart(new Date(dayKeyToUtcMs(day))).getTime(), new Set());
  }
  for (const { user, claimDay } of claims) {
    const weekStart = getWeekStart(new Date(dayKeyToUtcMs(claimDay))).getTime();
    claimersByWeek.get(weekStart).add(user.toString());
  }
  return [...claimersByWeek.entries()].map(([weekStartMs, users]) => ({
    weekStart: new Date(weekStartMs),
    claimers: users.size,
  }));
}

// `from` and `to` are inclusive club-day keys (YYYY-MM-DD), at most MAX_RANGE_DAYS apart.
// Every day and every overlapping week appears, with 0 when nobody claimed. Weekly counts cover
// only claims inside the requested range, so a week cut by the range edge is a partial count.
async function getClaimCounts({ from, to }) {
  const { fromMs, toMs } = resolveRange({ from, to });
  const dayKeys = listDayKeys(fromMs, toMs);
  const claims = await loadMemberClaims(from, to);
  return {
    daily: countDaily(dayKeys, claims),
    weekly: countWeekly(dayKeys, claims),
  };
}

module.exports = { MAX_RANGE_DAYS, getClaimCounts };
