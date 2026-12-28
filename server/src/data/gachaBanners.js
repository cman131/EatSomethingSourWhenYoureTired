// Checked-in gacha banner definitions, in the shape `seedBanners` (utils/gachaBannerService.js)
// and `POST /api/gacha/admin/seed` accept. Gacha-exclusive items are defined inline on the banner
// that introduces them; they are keyed by name, so an item reused on a later banner must repeat
// the same name and fields.
//
// To add the next banner, append another entry to GACHA_BANNERS. Active windows must not overlap
// (back-to-back is fine: a window closes at its `endsAt` instant and the next may open at it).
// gachaBanners.test.js checks every entry against the flair category list and the rarities in
// gachaConfig, and that the whole list seeds cleanly and idempotently.
//
// PLACEHOLDER CONTENT: the first banner's real name, window, item list and art are an owner
// decision that has not been made (PRD OQ-5 who produces the items and how many a banner needs;
// OQ-4 banner length and cadence). The entry below only shows the structure. It is marked
// `isActive: false` so seeding it can never put placeholder items in front of members, and a test
// enforces that anything containing "PLACEHOLDER" stays inactive. To launch, replace it with the
// real definition, remove the marker and set `isActive: true` (or delete the property).
//
// Per item: `category` is one of FLAIR_CATEGORIES, `rarity` one of RARITIES, and `value` is what is
// stored in User.equippedFlair, so it must never change once members can own the item.

const GACHA_BANNERS = Object.freeze([
  {
    name: 'PLACEHOLDER Banner',
    startsAt: new Date('2099-01-01T00:00:00.000Z'),
    endsAt: new Date('2099-01-29T00:00:00.000Z'),
    isActive: false,
    items: [
      {
        name: 'PLACEHOLDER Common Item',
        description: 'Placeholder common gacha item. Replace before launch.',
        category: 'nameIcon',
        rarity: 'common',
        value: 'placeholder-common',
        sortOrder: 1,
      },
      {
        name: 'PLACEHOLDER Rare Item',
        description: 'Placeholder rare gacha item. Replace before launch.',
        category: 'profileBorder',
        rarity: 'rare',
        value: 'placeholder-rare',
        sortOrder: 1,
      },
      {
        name: 'PLACEHOLDER Epic Item',
        description: 'Placeholder epic gacha item. Replace before launch.',
        category: 'profileBackdrop',
        rarity: 'epic',
        value: 'placeholder-epic',
        sortOrder: 1,
      },
    ],
  },
]);

module.exports = { GACHA_BANNERS };
