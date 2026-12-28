const GachaBanner = require('../models/GachaBanner');
const ShopItem = require('../models/ShopItem');
const { RARITIES } = require('./gachaConfig');

// Same open/closed rule as shopService.isWithinWindow: a banner is open at its start instant and
// closed at its end instant, so a banner and its items never disagree at the boundary.
function runningNowFilter(now) {
  return { isActive: true, startsAt: { $lte: now }, endsAt: { $gt: now } };
}

function groupItemsByRarity(items) {
  return RARITIES.map(rarity => ({
    rarity,
    items: items
      .filter(item => item.rarity === rarity)
      .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name)),
  }));
}

// The banner running at `now` with its items populated and grouped by rarity in config order, or
// null when none is running.
async function getCurrentBanner(now = new Date()) {
  const banner = await GachaBanner.findOne(runningNowFilter(now))
    .sort({ startsAt: -1 })
    .populate('items')
    .lean();
  if (!banner) {
    return null;
  }

  const { items, ...fields } = banner;
  return { ...fields, itemsByRarity: groupItemsByRarity(items) };
}

// The earliest banner that has not started yet, for the "next one starts" message.
function getNextBanner(now = new Date()) {
  return GachaBanner.findOne({ isActive: true, startsAt: { $gt: now } })
    .sort({ startsAt: 1 })
    .select('name startsAt endsAt')
    .lean();
}

function windowsOverlap(a, b) {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

function describeWindow(banner) {
  return `"${banner.name}" (${banner.startsAt.toISOString()} to ${banner.endsAt.toISOString()})`;
}

function assertNoOverlap(banners) {
  for (let i = 0; i < banners.length; i += 1) {
    for (let j = i + 1; j < banners.length; j += 1) {
      if (windowsOverlap(banners[i], banners[j])) {
        throw new Error(
          `Banner windows overlap: ${describeWindow(banners[i])} and ${describeWindow(banners[j])}`
        );
      }
    }
  }
}

async function findOtherActiveBanners(excludedNames) {
  return GachaBanner.find({ isActive: true, name: { $nin: excludedNames } })
    .select('name startsAt endsAt')
    .lean();
}

function toItemDocument(definition) {
  const { name, description, category, value, tier, rarity, previewCss, sortOrder } = definition;
  return {
    name,
    description,
    category,
    value,
    rarity,
    // Gacha items are never sold, so the cost is only there to satisfy the schema.
    cost: 0,
    acquisition: 'gacha',
    ...(tier !== undefined && { tier }),
    ...(previewCss !== undefined && { previewCss }),
    ...(sortOrder !== undefined && { sortOrder }),
  };
}

async function validateDefinitions(definitions) {
  for (const definition of definitions) {
    await new GachaBanner({
      name: definition.name,
      startsAt: definition.startsAt,
      endsAt: definition.endsAt,
    }).validate();

    for (const item of definition.items ?? []) {
      await new ShopItem(toItemDocument(item)).validate();
    }
  }
}

// Gacha items are keyed by name within acquisition 'gacha', so a shop item with the same name is
// never touched. isActive is only ever set to true: an item that leaves a banner stays active so
// owners can keep equipping it.
function upsertGachaItem(definition) {
  const { name, ...fields } = toItemDocument(definition);
  return ShopItem.findOneAndUpdate(
    { name, acquisition: 'gacha' },
    { $set: { ...fields, isActive: true }, $setOnInsert: { name } },
    { upsert: true, new: true }
  );
}

async function upsertBanner(definition) {
  const itemIds = [];
  for (const itemDefinition of definition.items ?? []) {
    const item = await upsertGachaItem(itemDefinition);
    itemIds.push(item._id);
  }

  return GachaBanner.findOneAndUpdate(
    { name: definition.name },
    {
      $set: {
        startsAt: definition.startsAt,
        endsAt: definition.endsAt,
        items: itemIds,
        isActive: definition.isActive ?? true,
      },
      $setOnInsert: { name: definition.name },
    },
    { upsert: true, new: true }
  );
}

// Idempotent: upserts each banner by name and each gacha item by name, so running it twice changes
// nothing. Validation and the overlap check run before any write, so a rejected seed leaves the
// database untouched. Overlapping windows are a data error and are rejected rather than resolved.
//
// Re-seeding a banner that is already live changes its item pool, and therefore its odds.
async function seedBanners(definitions) {
  await validateDefinitions(definitions);

  const incoming = definitions.filter(definition => definition.isActive ?? true);
  const stored = await findOtherActiveBanners(definitions.map(definition => definition.name));
  assertNoOverlap([...incoming, ...stored]);

  const banners = [];
  for (const definition of definitions) {
    banners.push(await upsertBanner(definition));
  }
  return banners;
}

module.exports = {
  getCurrentBanner,
  getNextBanner,
  seedBanners,
};
