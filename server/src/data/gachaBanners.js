// Checked-in gacha banner definitions, in the shape `seedBanners` (utils/gachaBannerService.js)
// and `POST /api/gacha/admin/seed` accept. Gacha-exclusive items are defined inline on the banner
// that introduces them; they are keyed by name, so an item reused on a later banner must repeat
// the same name and fields.
//
// To add the next banner, append another entry to GACHA_BANNERS. Active windows must not overlap
// (back-to-back is fine: a window closes at its `endsAt` instant and the next may open at it).
// gachaBanners.test.js checks every entry against the flair category list and the rarities in
// gachaConfig, and that the whole list seeds cleanly and idempotently. The client test
// gachaBannerFlair.test.ts checks that every item's `value` is registered in flairUtils.ts and
// styled in flair.css.
//
// Per item: `category` is one of FLAIR_CATEGORIES, `rarity` one of RARITIES, and `value` is what is
// stored in User.equippedFlair, so it must never change once members can own the item. `tier`
// mirrors the client's flairUtils registry (entry, mid, premium) so previews render the same way
// as shop flair: common = entry, rare = mid, epic = premium. `sortOrder` is per category.
//
// Do not edit a banner's item list once its window has opened: re-seeding a live banner changes
// its pool, and therefore its odds.
//
// A new banner needs real names and values from the owner (PRD OQ-5). Window dates are midnight
// club time (America/New_York); the first window is a two-week run (OQ-4, still to be confirmed).
// Banners that are only drafts can be added with `isActive: false`, so seeding never exposes them.

const GACHA_BANNERS = Object.freeze([
  {
    name: 'Winter Lanterns',
    // Midnight America/New_York (UTC-5) on 4 Jan 2027 through 18 Jan 2027.
    startsAt: new Date('2027-01-04T05:00:00.000Z'),
    endsAt: new Date('2027-01-18T05:00:00.000Z'),
    isActive: true,
    items: [
      // Common: emoji icons and a text title, which need no new CSS.
      {
        name: 'Red Envelope',
        description: 'A lucky New Year envelope',
        category: 'nameIcon',
        rarity: 'common',
        tier: 'entry',
        value: '🧧',
        sortOrder: 1,
      },
      {
        name: 'Carp Streamer',
        description: 'A koinobori flying in the cold wind',
        category: 'nameIcon',
        rarity: 'common',
        tier: 'entry',
        value: '🎏',
        sortOrder: 2,
      },
      {
        name: 'Lantern Keeper',
        description: 'Tends the lights through the longest nights',
        category: 'title',
        rarity: 'common',
        tier: 'entry',
        value: 'Lantern Keeper',
        sortOrder: 1,
      },
      // Rare: glowing mid-tier icons and a mid-tier title.
      {
        name: 'Moon Viewing',
        description: 'Tsukimi on a clear winter night',
        category: 'nameIcon',
        rarity: 'rare',
        tier: 'mid',
        value: '🎑',
        sortOrder: 3,
      },
      {
        name: 'Moon Rabbit',
        description: 'Pounding mochi under the full moon',
        category: 'nameIcon',
        rarity: 'rare',
        tier: 'mid',
        value: '🐇',
        sortOrder: 4,
      },
      {
        name: 'Snowed-In Tenpai',
        description: 'One tile from winning, and nowhere to go',
        category: 'title',
        rarity: 'rare',
        tier: 'mid',
        value: 'Snowed-In Tenpai',
        sortOrder: 2,
      },
      // Epic: animated CSS flair (styles live in client/src/styles/flair.css).
      {
        name: 'Paper Lanterns',
        description: 'Warm lantern glow drifting around the ring',
        category: 'profileBorder',
        rarity: 'epic',
        tier: 'premium',
        value: 'flair-border-lanterns',
        sortOrder: 1,
      },
      {
        name: 'First Snowfall',
        description: 'Midnight sky slowly brightening to snow-white and back',
        category: 'profileBackdrop',
        rarity: 'epic',
        tier: 'premium',
        value: 'flair-backdrop-snowfall',
        sortOrder: 1,
      },
    ],
  },
]);

module.exports = { GACHA_BANNERS };
