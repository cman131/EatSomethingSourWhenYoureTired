# Limited Flair Gacha Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let registered members claim one free flair pull per day, buy extra pulls with points, turn duplicates into tickets, and redeem tickets for any item on the current limited banner.

**Architecture:** Banners and their gacha-exclusive flair are defined in code and seeded into MongoDB (no admin screen). The server rolls pulls from the active banner and grants them with one guarded `User` update, the same pattern `shopService.js` uses for purchases, so points, tickets and ownership can never disagree. A `GachaPull` row per pull is both the audit trail and the free-pull claim log (a unique index makes "one free pull per club day" a database guarantee). The client adds one public banner page.

**Tech Stack:** Node.js/Express 4 (CommonJS), Mongoose 7, Jest + supertest (server, real MongoDB); React 18 + TypeScript, Tailwind, React Testing Library (client).

**Source PRD:** `plans/limited-flair-gacha/prd.md`. AC numbers below refer to it.

---

## Decisions this plan locks in

These resolve things the PRD leaves to implementation. Change them in one place, `gachaConfig.js`, if product decides otherwise.

| Topic | Decision |
|-------|----------|
| Provisional numbers (PRD OQ-1, OQ-2, OQ-3) | Rarity odds 70/25/5 (common/rare/epic), paid pull 25 points, duplicate gives 1/3/8 tickets, redeeming costs 5/15/40 tickets, club timezone `America/New_York`. All live in `server/src/utils/gachaConfig.js` and are served to the client, never hardcoded there. |
| Free-pull "one per day" guarantee | Unique partial index on `GachaPull (user, freeDayKey)`. The pull row is inserted first as a reservation and deleted if the grant fails, so a failed pull never uses up the day (AC-11). |
| Gacha items vs the shop | New `ShopItem.acquisition` value `'gacha'`. Every place that excludes `'earned'` items from sale must exclude `'gacha'` too (Task 4). Owners keep items forever because ownership is a normal `purchasedItems` entry. |
| Ledger | A paid pull writes one `gacha_pull` row with a negative amount, so `pointsReconciliation.js` stays balanced. Free pulls and tickets are not points and never touch the ledger. |
| Public banner page | `GET /api/gacha/banner` uses `optionalAuth` so signed-out visitors see items and odds (AC-26). Every write route requires `authenticateToken`. |
| Router clock | The router is a factory, `buildGachaRouter(getNow)`, so route tests can pin the clock to a fixed date. `server.js` mounts the default one. |

## Known gaps (accepted, not hidden)

- A server crash between reserving a free pull and granting it leaves that day's free pull spent with nothing granted. The window is a few milliseconds; the fix would be a background sweeper, which the project does not have.
- A failed ledger insert after a successful paid pull is logged, not surfaced (same as `recordPurchaseInLedger` in `shopService.js`). `pointsReconciliation.js` exists to catch this drift.
- Re-running the seed on a live banner changes its item pool and therefore its odds. Edit banners only before `startsAt`.

## File structure

**Create (server)**
- `server/src/utils/gachaConfig.js`: all gacha numbers.
- `server/src/utils/gachaFailure.js`: the failure-reason enum shared by grant and service code.
- `server/src/utils/clubDay.js`: `clubDayKey`, `nextClubMidnight`.
- `server/src/utils/gachaRoll.js`: `rollRarity`, `rollFromBanner` (pure, injectable RNG).
- `server/src/models/GachaBanner.js`, `server/src/models/GachaPull.js`.
- `server/src/utils/gachaGrantService.js`: guarded `User` updates for pulls and ticket redemption.
- `server/src/utils/gachaService.js`: banner lookup, member state, free/paid pull, redeem, claim counts.
- `server/src/utils/gachaTestFixtures.js`: test helpers (not a `.test.js`, so Jest does not run it).
- `server/src/routes/gacha.js`: the HTTP layer.
- `server/src/data/gachaBanners.js`: the banner definitions (the launch banner).
- `server/src/utils/gachaBannerSeeder.js`, `server/scripts/seedGachaBanners.js`.
- A `.test.js` next to each of the above that has logic.

**Modify (server)**
- `server/src/models/ShopItem.js`, `PointTransaction.js`, `User.js`.
- `server/src/utils/shopService.js`, `server/src/routes/shop.js`, `server/scripts/seedShop.js`, `server/src/utils/userProfileContract.js`.
- `server/src/server.js`, `server/package.json`.

**Create (client)**
- `client/src/components/gacha/OddsTable.tsx`, `PullResultDialog.tsx`, `BannerItems.tsx`.
- `client/src/pages/Gacha.tsx`.
- A test next to each.

**Modify (client)**
- `client/src/services/api.ts`, `client/src/App.tsx`, `client/src/components/Layout.tsx`, `client/src/pages/Points.tsx`, `client/src/pages/Shop.tsx`.

## Running tests

Use a **private database**, because parallel sessions otherwise collide on shared test data. Commands below assume Git Bash.

```bash
# server (single file)
cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/utils/clubDay.test.js

# client (single file; --watchAll=false is mandatory or the process hangs)
cd client && npm test -- --watchAll=false --testPathPattern="pages/__tests__/Gacha"
```

Code style: 2-space indent, K&R braces, braces on every `if`, final newline, `async/await` only, route handlers catch errors and respond (never leave a rejection unhandled).

---

## Task 1: Gacha config and club-day helpers

**Files:**
- Create: `server/src/utils/gachaConfig.js`
- Create: `server/src/utils/clubDay.js`
- Test: `server/src/utils/gachaConfig.test.js`, `server/src/utils/clubDay.test.js`

- [ ] **Step 1: Write the failing tests**

`server/src/utils/gachaConfig.test.js`:

```js
const {
  RARITIES,
  RARITY_ODDS,
  RARITY_TIER,
  DUPLICATE_TICKETS,
  TICKET_REDEEM_COST,
  PAID_PULL_COST,
} = require('./gachaConfig');

describe('gachaConfig', () => {
  test('odds cover every rarity and sum to one', () => {
    expect(Object.keys(RARITY_ODDS).sort()).toEqual([...RARITIES].sort());
    const total = RARITIES.reduce((sum, rarity) => sum + RARITY_ODDS[rarity], 0);
    expect(total).toBeCloseTo(1, 10);
  });

  test('every per-rarity table has an entry for every rarity', () => {
    for (const table of [RARITY_TIER, DUPLICATE_TICKETS, TICKET_REDEEM_COST]) {
      expect(Object.keys(table).sort()).toEqual([...RARITIES].sort());
    }
  });

  test('rarer items give more tickets and cost more tickets to redeem', () => {
    expect(DUPLICATE_TICKETS.common).toBeLessThan(DUPLICATE_TICKETS.rare);
    expect(DUPLICATE_TICKETS.rare).toBeLessThan(DUPLICATE_TICKETS.epic);
    expect(TICKET_REDEEM_COST.common).toBeLessThan(TICKET_REDEEM_COST.rare);
    expect(TICKET_REDEEM_COST.rare).toBeLessThan(TICKET_REDEEM_COST.epic);
  });

  test('a paid pull costs a positive whole number of points', () => {
    expect(Number.isInteger(PAID_PULL_COST)).toBe(true);
    expect(PAID_PULL_COST).toBeGreaterThan(0);
  });
});
```

`server/src/utils/clubDay.test.js`:

```js
const { clubDayKey, nextClubMidnight } = require('./clubDay');

describe('clubDayKey', () => {
  test('a late evening in the club timezone belongs to that local day', () => {
    expect(clubDayKey(new Date('2026-12-28T03:00:00.000Z'))).toBe('2026-12-27');
  });

  test('the day rolls over at local midnight, not UTC midnight', () => {
    expect(clubDayKey(new Date('2026-12-28T04:59:59.000Z'))).toBe('2026-12-27');
    expect(clubDayKey(new Date('2026-12-28T05:00:00.000Z'))).toBe('2026-12-28');
  });
});

describe('nextClubMidnight', () => {
  test('returns the next local midnight in standard time', () => {
    const next = nextClubMidnight(new Date('2026-12-27T15:00:00.000Z'));
    expect(next.toISOString()).toBe('2026-12-28T05:00:00.000Z');
  });

  test('is exact across the spring daylight-saving change', () => {
    const next = nextClubMidnight(new Date('2027-03-14T12:00:00.000Z'));
    expect(next.toISOString()).toBe('2027-03-15T04:00:00.000Z');
  });

  test('the instant it returns is the first moment of the next day', () => {
    const start = new Date('2026-07-04T18:30:00.000Z');
    const next = nextClubMidnight(start);
    expect(clubDayKey(next)).not.toBe(clubDayKey(start));
    expect(clubDayKey(new Date(next.getTime() - 1))).toBe(clubDayKey(start));
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && npx jest src/utils/gachaConfig.test.js src/utils/clubDay.test.js`
Expected: FAIL with "Cannot find module './gachaConfig'" and "Cannot find module './clubDay'".

- [ ] **Step 3: Write the implementation**

`server/src/utils/gachaConfig.js`:

```js
// Single source of truth for every gacha number. The client reads these through GET /api/gacha/banner
// and never hardcodes them. Values are provisional product decisions (plans/limited-flair-gacha/prd.md):
// pricing is OQ-1, odds are OQ-2, the club timezone is OQ-3. Change them here and nowhere else.

const RARITIES = Object.freeze(['common', 'rare', 'epic']);

const RARITY_ODDS = Object.freeze({ common: 0.7, rare: 0.25, epic: 0.05 });

// Reuses the existing ShopItem tiers so gacha items render with the same preview styling.
const RARITY_TIER = Object.freeze({ common: 'entry', rare: 'mid', epic: 'premium' });

const PAID_PULL_COST = 25;

// Tickets a member receives when a pull lands on an item they already own.
const DUPLICATE_TICKETS = Object.freeze({ common: 1, rare: 3, epic: 8 });

// Tickets needed to choose an item of that rarity from the current banner.
const TICKET_REDEEM_COST = Object.freeze({ common: 5, rare: 15, epic: 40 });

// All three club locations (Charleston, Charlotte, Washington D.C.) are in this timezone.
const CLUB_TIMEZONE = 'America/New_York';

module.exports = {
  RARITIES,
  RARITY_ODDS,
  RARITY_TIER,
  PAID_PULL_COST,
  DUPLICATE_TICKETS,
  TICKET_REDEEM_COST,
  CLUB_TIMEZONE,
};
```

`server/src/utils/clubDay.js`:

```js
// The free daily pull renews at midnight in one club timezone. There is no scheduler (see
// .claude/rules/context.md), so "which day is it" is always computed from the clock.

const { CLUB_TIMEZONE } = require('./gachaConfig');

const MS_PER_HOUR = 60 * 60 * 1000;
// A local day is 23, 24 or 25 hours long; 26 hours always reaches the next day.
const SEARCH_WINDOW_MS = 26 * MS_PER_HOUR;

// en-CA formats as YYYY-MM-DD.
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLUB_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function clubDayKey(date) {
  return dayFormatter.format(date);
}

// Binary search for the first millisecond whose club day differs from `now`'s. Searching, rather
// than adding "hours until midnight", keeps it exact across daylight-saving changes.
function nextClubMidnight(now) {
  const currentKey = clubDayKey(now);
  let low = now.getTime();
  let high = low + SEARCH_WINDOW_MS;

  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (clubDayKey(new Date(middle)) === currentKey) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return new Date(high);
}

module.exports = { clubDayKey, nextClubMidnight };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && npx jest src/utils/gachaConfig.test.js src/utils/clubDay.test.js`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/utils/gachaConfig.js server/src/utils/clubDay.js server/src/utils/gachaConfig.test.js server/src/utils/clubDay.test.js
git commit -m "feat: add gacha config and club-day helpers"
```

---

## Task 2: Pull rolling logic

**Files:**
- Create: `server/src/utils/gachaRoll.js`
- Test: `server/src/utils/gachaRoll.test.js`

- [ ] **Step 1: Write the failing test**

`server/src/utils/gachaRoll.test.js`:

```js
const { rollRarity, rollFromBanner } = require('./gachaRoll');

// Returns the given numbers in order, then repeats the last one.
function scriptedRng(...values) {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value;
  };
}

describe('rollRarity', () => {
  test.each([
    [0.0, 'common'],
    [0.69, 'common'],
    [0.71, 'rare'],
    [0.94, 'rare'],
    [0.96, 'epic'],
    [0.999, 'epic'],
  ])('a roll of %s lands on %s', (roll, expected) => {
    expect(rollRarity(scriptedRng(roll))).toBe(expected);
  });
});

describe('rollFromBanner', () => {
  const banner = {
    items: [
      { item: { _id: 'c1' }, rarity: 'common' },
      { item: { _id: 'c2' }, rarity: 'common' },
      { item: { _id: 'r1' }, rarity: 'rare' },
      { item: { _id: 'e1' }, rarity: 'epic' },
    ],
  };

  test('picks an item of the rolled rarity', () => {
    const result = rollFromBanner(banner, scriptedRng(0.96, 0.0));
    expect(result).toEqual({ item: { _id: 'e1' }, rarity: 'epic' });
  });

  test('chooses uniformly among items of the same rarity', () => {
    expect(rollFromBanner(banner, scriptedRng(0.1, 0.0)).item._id).toBe('c1');
    expect(rollFromBanner(banner, scriptedRng(0.1, 0.6)).item._id).toBe('c2');
  });

  test('throws when the banner has no item of the rolled rarity', () => {
    const noEpic = { items: banner.items.filter(entry => entry.rarity !== 'epic') };
    expect(() => rollFromBanner(noEpic, scriptedRng(0.96, 0.0))).toThrow(/no epic items/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/utils/gachaRoll.test.js`
Expected: FAIL with "Cannot find module './gachaRoll'".

- [ ] **Step 3: Write minimal implementation**

`server/src/utils/gachaRoll.js`:

```js
// Pure rolling logic. The RNG is a parameter so tests can script every roll.

const { RARITIES, RARITY_ODDS } = require('./gachaConfig');

function rollRarity(rng = Math.random) {
  const roll = rng();
  let cumulative = 0;

  for (const rarity of RARITIES) {
    cumulative += RARITY_ODDS[rarity];
    if (roll < cumulative) {
      return rarity;
    }
  }

  return RARITIES[RARITIES.length - 1];
}

function pickEntry(entries, rarity, rng) {
  const candidates = entries.filter(entry => entry.rarity === rarity);
  if (candidates.length === 0) {
    throw new Error(`Banner has no ${rarity} items`);
  }
  return candidates[Math.floor(rng() * candidates.length)];
}

// `banner.items` entries look like { item, rarity }; `item` is the populated ShopItem.
function rollFromBanner(banner, rng = Math.random) {
  const rarity = rollRarity(rng);
  const entry = pickEntry(banner.items, rarity, rng);
  return { item: entry.item, rarity };
}

module.exports = { rollRarity, rollFromBanner };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/utils/gachaRoll.test.js`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/utils/gachaRoll.js server/src/utils/gachaRoll.test.js
git commit -m "feat: add gacha pull rolling logic"
```

---

## Task 3: Models and schema changes

**Files:**
- Create: `server/src/models/GachaBanner.js`, `server/src/models/GachaPull.js`
- Modify: `server/src/models/ShopItem.js:16`, `server/src/models/PointTransaction.js:23-24`, `server/src/models/User.js:159-162`, `server/src/utils/userProfileContract.js:7-13`
- Test: `server/src/models/GachaBanner.test.js`, `server/src/models/GachaPull.test.js`, `server/src/models/ShopItem.test.js` (add a test)

- [ ] **Step 1: Write the failing tests**

`server/src/models/GachaBanner.test.js`:

```js
const mongoose = require('mongoose');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
});

afterAll(async () => {
  await mongoose.connection.close();
});

const GachaBanner = require('./GachaBanner');

describe('GachaBanner', () => {
  const itemId = new mongoose.Types.ObjectId();

  test('accepts a banner whose end is after its start', async () => {
    const banner = new GachaBanner({
      key: 'test-gacha-model-valid',
      name: 'Valid',
      startsAt: new Date('2090-01-01T00:00:00Z'),
      endsAt: new Date('2090-01-08T00:00:00Z'),
      items: [{ item: itemId, rarity: 'common' }],
    });
    await expect(banner.validate()).resolves.toBeUndefined();
  });

  test('rejects a banner that ends before it starts', async () => {
    const banner = new GachaBanner({
      key: 'test-gacha-model-backwards',
      name: 'Backwards',
      startsAt: new Date('2090-01-08T00:00:00Z'),
      endsAt: new Date('2090-01-01T00:00:00Z'),
    });
    await expect(banner.validate()).rejects.toThrow(/endsAt/);
  });

  test('rejects an unknown rarity', async () => {
    const banner = new GachaBanner({
      key: 'test-gacha-model-rarity',
      name: 'Bad rarity',
      startsAt: new Date('2090-01-01T00:00:00Z'),
      endsAt: new Date('2090-01-08T00:00:00Z'),
      items: [{ item: itemId, rarity: 'mythic' }],
    });
    await expect(banner.validate()).rejects.toThrow(/rarity/);
  });
});
```

`server/src/models/GachaPull.test.js`:

```js
const mongoose = require('mongoose');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await require('./GachaPull').init();
});

afterAll(async () => {
  await mongoose.connection.close();
});

const GachaPull = require('./GachaPull');

const userId = new mongoose.Types.ObjectId();
const base = () => ({
  user: userId,
  banner: new mongoose.Types.ObjectId(),
  item: new mongoose.Types.ObjectId(),
  rarity: 'common',
});

afterEach(async () => {
  await GachaPull.deleteMany({ user: userId });
});

describe('GachaPull', () => {
  test('allows only one free pull per member per club day', async () => {
    await GachaPull.create({ ...base(), kind: 'free', freeDayKey: '2090-01-05' });
    await expect(
      GachaPull.create({ ...base(), kind: 'free', freeDayKey: '2090-01-05' })
    ).rejects.toMatchObject({ code: 11000 });
  });

  test('allows a free pull on a different day', async () => {
    await GachaPull.create({ ...base(), kind: 'free', freeDayKey: '2090-01-05' });
    await expect(
      GachaPull.create({ ...base(), kind: 'free', freeDayKey: '2090-01-06' })
    ).resolves.toBeDefined();
  });

  test('allows any number of paid and ticket pulls on the same day', async () => {
    await GachaPull.create({ ...base(), kind: 'paid', pointsSpent: 25 });
    await GachaPull.create({ ...base(), kind: 'paid', pointsSpent: 25 });
    await GachaPull.create({ ...base(), kind: 'ticket', ticketsSpent: 5 });
    expect(await GachaPull.countDocuments({ user: userId })).toBe(3);
  });

  test('rejects an unknown kind', async () => {
    await expect(GachaPull.create({ ...base(), kind: 'bonus' })).rejects.toThrow(/kind/);
  });
});
```

Add to the end of `server/src/models/ShopItem.test.js` (inside the existing `describe('ShopItem acquisition fields'` block, or as a new `describe` using the file's existing connection setup):

```js
describe('ShopItem gacha acquisition', () => {
  test('accepts the gacha acquisition type', async () => {
    const item = new ShopItem({
      name: 'test-gacha-model-item',
      description: 'A gacha item',
      category: 'title',
      cost: 0,
      value: 'test-gacha-model-value',
      acquisition: 'gacha',
    });
    await expect(item.validate()).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/models/GachaBanner.test.js src/models/GachaPull.test.js src/models/ShopItem.test.js`
Expected: FAIL with "Cannot find module './GachaBanner'" (and the ShopItem test failing on the enum).

- [ ] **Step 3: Write the implementation**

`server/src/models/GachaBanner.js`:

```js
const mongoose = require('mongoose');
const { RARITIES } = require('../utils/gachaConfig');

const bannerItemSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', required: true },
  rarity: { type: String, enum: RARITIES, required: true },
}, { _id: false });

const gachaBannerSchema = new mongoose.Schema({
  // Stable identifier from server/src/data/gachaBanners.js; the seeder upserts on it.
  key: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  items: { type: [bannerItemSchema], default: [] },
}, { timestamps: true });

gachaBannerSchema.index({ startsAt: 1, endsAt: 1 });

gachaBannerSchema.pre('validate', function(next) {
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate('endsAt', 'endsAt must be after startsAt');
  }
  next();
});

module.exports = mongoose.model('GachaBanner', gachaBannerSchema);
```

`server/src/models/GachaPull.js`:

```js
const mongoose = require('mongoose');
const { RARITIES } = require('../utils/gachaConfig');

// One row per pull or ticket redemption: the audit trail, and for kind "free" the claim log that
// the maintainer counts come from. The partial unique index below is what makes "one free pull
// per member per club day" a database guarantee rather than a read-then-write race.
const gachaPullSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  banner: { type: mongoose.Schema.Types.ObjectId, ref: 'GachaBanner', required: true },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', required: true },
  rarity: { type: String, enum: RARITIES, required: true },
  kind: { type: String, enum: ['free', 'paid', 'ticket'], required: true },
  pointsSpent: { type: Number, default: 0 },
  ticketsSpent: { type: Number, default: 0 },
  ticketsGranted: { type: Number, default: 0 },
  duplicate: { type: Boolean, default: false },
  // YYYY-MM-DD in the club timezone. Only set on free pulls; absent elsewhere so the index skips them.
  freeDayKey: { type: String, default: undefined },
}, { timestamps: true });

gachaPullSchema.index({ user: 1, createdAt: -1 });
gachaPullSchema.index({ kind: 1, freeDayKey: 1 });
gachaPullSchema.index(
  { user: 1, freeDayKey: 1 },
  { unique: true, partialFilterExpression: { freeDayKey: { $type: 'string' } } }
);

module.exports = mongoose.model('GachaPull', gachaPullSchema);
```

Edit `server/src/models/ShopItem.js:16`:

```js
  // 'earned' items are granted for achievements; 'gacha' items are won from gacha banners. Neither is
  // ever purchasable from the shop.
  acquisition: { type: String, enum: ['shop', 'earned', 'gacha'], default: 'shop' },
```

Edit `server/src/models/PointTransaction.js`, after `'weekly_streak_bonus',` add:

```js
  'gacha_pull', // negative amount; the member spent points on one gacha pull
```

Edit `server/src/models/User.js`, after the `totalPointsEarned` field (line ~162) add:

```js
  // Earned from duplicate gacha pulls; spent to choose an item from the current banner.
  gachaTickets: {
    type: Number,
    default: 0,
    min: 0,
  },
```

Edit `server/src/utils/userProfileContract.js`, add `'gachaTickets',` to `OWNER_ONLY_FIELDS` after `'pointsBalance',`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/models src/utils/userProfileContract`
Expected: PASS. If an existing test enumerates `OWNER_ONLY_FIELDS` exactly and now fails, update its expected list to include `gachaTickets`.

- [ ] **Step 5: Commit**

```bash
git add server/src/models server/src/utils/userProfileContract.js
git commit -m "feat: add gacha banner and pull models, tickets balance and gacha item type"
```

---

## Task 4: Keep gacha items out of the regular shop (AC-23)

Everything that excludes `'earned'` items must exclude `'gacha'` too. Three places: the purchase check, the shop list filter, and the two catalog-seeding paths (which also deactivate items missing from the catalog and would otherwise switch gacha items off).

**Files:**
- Modify: `server/src/utils/shopService.js:58-73`, `server/src/routes/shop.js:280-302`, `server/scripts/seedShop.js:11-32`
- Test: `server/src/routes/shop.test.js` (add a `describe`)

- [ ] **Step 1: Write the failing test**

Add to the end of `server/src/routes/shop.test.js`:

```js
describe('gacha-exclusive items', () => {
  let gachaItem;

  beforeEach(async () => {
    gachaItem = await ShopItem.create({
      name: 'test-shop-route-gacha-item',
      description: 'Won from a banner',
      category: 'title',
      cost: 0,
      value: 'test-shop-route-gacha-value',
      acquisition: 'gacha',
      tier: 'entry',
    });
  });

  test('are not listed in the shop', async () => {
    const res = await request(app).get('/api/shop');

    const titles = res.body.data.title ?? [];
    expect(titles.find(i => i.name === 'test-shop-route-gacha-item')).toBeUndefined();
  });

  test('cannot be bought', async () => {
    const res = await request(app).post('/api/shop/purchase').send({ itemId: gachaItem._id.toString() });

    expect(res.status).toBe(404);
    const fresh = await User.findById(user._id);
    expect(fresh.pointsBalance).toBe(500);
    expect(fresh.purchasedItems).toHaveLength(0);
  });

  test('are left active by the catalog seed', async () => {
    const admin = await User.create({
      displayName: 'test-shop-route-admin',
      email: 'test-shop-route-admin@example.com',
      password: 'password123',
      clubAffiliation: 'Charleston',
      isAdmin: true,
    });

    const res = await request(buildTestApp(admin)).post('/api/shop/seed');

    expect(res.status).toBe(200);
    const fresh = await ShopItem.findById(gachaItem._id);
    expect(fresh.isActive).toBe(true);
  });
});
```

(The file's existing `beforeEach` already deletes users and items whose names start with `test-shop-route`, which covers the admin and the gacha item above.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/routes/shop.test.js -t "gacha-exclusive"`
Expected: FAIL. The listing test finds the item, the purchase succeeds with 200, and the seed deactivates the item.

- [ ] **Step 3: Write the implementation**

In `server/src/utils/shopService.js` replace lines 58-73 (`isPurchasable` and `purchasableItemsFilter`) with:

```js
// Items that are never sold in the shop: 'earned' ones are granted for achievements and 'gacha'
// ones are won from banners. Legacy rows have no acquisition field and count as shop items.
const NON_SHOP_ACQUISITIONS = ['earned', 'gacha'];

function isPurchasable(item, now = new Date()) {
  return item.isActive && !NON_SHOP_ACQUISITIONS.includes(item.acquisition) && isWithinWindow(item, now);
}

// Query form of isPurchasable, so the shop list and the purchase route cannot disagree.
function purchasableItemsFilter(now = new Date()) {
  return {
    isActive: true,
    acquisition: { $nin: NON_SHOP_ACQUISITIONS },
    $and: [
      { $or: [{ availableFrom: null }, { availableFrom: { $lte: now } }] },
      { $or: [{ availableUntil: null }, { availableUntil: { $gt: now } }] },
    ],
  };
}
```

and add `NON_SHOP_ACQUISITIONS,` to `module.exports` in the same file.

In `server/src/routes/shop.js` change the import on line 4 to:

```js
const {
  purchaseItem,
  isPurchasable,
  purchasableItemsFilter,
  PurchaseFailure,
  NON_SHOP_ACQUISITIONS,
} = require('../utils/shopService');
```

and in the seed route replace the two `acquisition: { $ne: 'earned' }` filters (lines ~283 and ~290) with `acquisition: { $nin: NON_SHOP_ACQUISITIONS }`, and update the comment above them to read "Earned and gacha items are created outside the catalog and are never part of it, so they are left alone."

In `server/scripts/seedShop.js` add `const { NON_SHOP_ACQUISITIONS } = require('../src/utils/shopService');` under the other requires, and change the two filters:

```js
  const deactivated = await ShopItem.updateMany(
    { name: { $nin: catalogNames }, acquisition: { $nin: NON_SHOP_ACQUISITIONS } },
    { $set: { isActive: false } }
  );
```

```js
    const result = await ShopItem.findOneAndUpdate(
      { name, acquisition: { $nin: NON_SHOP_ACQUISITIONS } },
```

(The script previously deactivated earned prestige titles too; this fixes that as a side effect.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/routes/shop.test.js src/data/shopCatalog.test.js`
Expected: PASS, including all pre-existing shop tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/utils/shopService.js server/src/routes/shop.js server/scripts/seedShop.js server/src/routes/shop.test.js
git commit -m "fix: keep gacha items out of the shop list, purchase route and catalog seeds"
```

---

## Task 5: Test fixtures and the grant service

The grant service does the money-and-ownership work. It must be a single guarded update per attempt so concurrent requests can never overspend or double-grant.

**Files:**
- Create: `server/src/utils/gachaFailure.js`, `server/src/utils/gachaTestFixtures.js`, `server/src/utils/gachaGrantService.js`
- Test: `server/src/utils/gachaGrantService.test.js`

- [ ] **Step 1: Create the shared enum and the fixtures**

`server/src/utils/gachaFailure.js`:

```js
// Why a gacha action did not happen. Routes map each value to an HTTP status.
const GachaFailure = Object.freeze({
  NoActiveBanner: 'no_active_banner',
  AlreadyClaimed: 'already_claimed',
  InsufficientPoints: 'insufficient_points',
  InsufficientTickets: 'insufficient_tickets',
  AlreadyOwned: 'already_owned',
  ItemNotOnBanner: 'item_not_on_banner',
  UserNotFound: 'user_not_found',
  Contention: 'contention',
});

module.exports = { GachaFailure };
```

`server/src/utils/gachaTestFixtures.js`:

```js
// Test-only helpers. Not a .test.js file, so Jest does not run it. Everything created here is
// tracked and removed by cleanupGachaFixtures(), so parallel test files never delete each other's data.

const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const { RARITIES, RARITY_TIER } = require('./gachaConfig');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const created = { userIds: [], bannerIds: [], itemIds: [] };
let sequence = 0;

function nextId() {
  sequence += 1;
  return `${sequence}-${Math.random().toString(36).slice(2, 7)}`;
}

// Each test file passes its own `fileIndex` so its banner window never overlaps another file's:
// the service looks up the active banner by the `now` it is given, so files stay independent.
// 17:00 UTC is noon in the club timezone, safely in the middle of a club day.
function testClock(fileIndex) {
  const now = new Date(Date.UTC(2090 + fileIndex, 0, 5, 17, 0, 0));
  return {
    now,
    startsAt: new Date(now.getTime() - DAY_MS),
    endsAt: new Date(now.getTime() + 13 * DAY_MS),
  };
}

async function createGachaUser(overrides = {}) {
  const id = nextId();
  const user = await User.create({
    displayName: `test-gacha-${id}`,
    email: `test-gacha-${id}@example.com`,
    password: 'password123',
    clubAffiliation: 'Charleston',
    pointsBalance: 100,
    totalPointsEarned: 100,
    ...overrides,
  });
  created.userIds.push(user._id);
  return user;
}

async function createGuestUser() {
  const id = nextId();
  const user = await User.create({
    displayName: `test-gacha-guest-${id}`,
    isGuest: true,
    clubAffiliation: 'Charleston',
  });
  created.userIds.push(user._id);
  return user;
}

// One item per rarity, all titles so no flair CSS is involved.
async function createGachaBanner({ startsAt, endsAt }) {
  const id = nextId();
  const items = {};
  const entries = [];

  for (const rarity of RARITIES) {
    const item = await ShopItem.create({
      name: `test-gacha-item-${id}-${rarity}`,
      description: `A ${rarity} test item`,
      category: 'title',
      cost: 0,
      value: `test-gacha-value-${id}-${rarity}`,
      tier: RARITY_TIER[rarity],
      acquisition: 'gacha',
    });
    created.itemIds.push(item._id);
    items[rarity] = item;
    entries.push({ item: item._id, rarity });
  }

  const banner = await GachaBanner.create({
    key: `test-gacha-banner-${id}`,
    name: 'Test Banner',
    startsAt,
    endsAt,
    items: entries,
  });
  created.bannerIds.push(banner._id);

  return { banner, items };
}

async function cleanupGachaFixtures() {
  await GachaPull.deleteMany({ user: { $in: created.userIds } });
  await PointTransaction.deleteMany({ user: { $in: created.userIds } });
  await User.deleteMany({ _id: { $in: created.userIds } });
  await GachaBanner.deleteMany({ _id: { $in: created.bannerIds } });
  await ShopItem.deleteMany({ _id: { $in: created.itemIds } });
  created.userIds = [];
  created.bannerIds = [];
  created.itemIds = [];
}

module.exports = {
  HOUR_MS,
  DAY_MS,
  testClock,
  createGachaUser,
  createGuestUser,
  createGachaBanner,
  cleanupGachaFixtures,
};
```

- [ ] **Step 2: Write the failing grant-service test**

`server/src/utils/gachaGrantService.test.js`:

```js
const mongoose = require('mongoose');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
});

afterAll(async () => {
  await mongoose.connection.close();
});

const User = require('../models/User');
const { applyPullOutcome, applyTicketRedemption } = require('./gachaGrantService');
const { GachaFailure } = require('./gachaFailure');
const { DUPLICATE_TICKETS } = require('./gachaConfig');
const {
  testClock,
  createGachaUser,
  createGuestUser,
  createGachaBanner,
  cleanupGachaFixtures,
} = require('./gachaTestFixtures');

const clock = testClock(1);
let items;

beforeEach(async () => {
  ({ items } = await createGachaBanner(clock));
});

afterEach(cleanupGachaFixtures);

describe('applyPullOutcome', () => {
  test('grants a new item and charges the cost', async () => {
    const user = await createGachaUser({ pointsBalance: 100 });

    const outcome = await applyPullOutcome(user._id, { item: items.rare, rarity: 'rare', pointsCost: 25 });

    expect(outcome).toEqual({ granted: true, duplicate: false, ticketsGranted: 0 });
    const fresh = await User.findById(user._id);
    expect(fresh.pointsBalance).toBe(75);
    expect(fresh.purchasedItems.map(p => p.item.toString())).toEqual([items.rare._id.toString()]);
    expect(fresh.gachaTickets).toBe(0);
  });

  test('gives tickets instead of a second copy for a duplicate', async () => {
    const user = await createGachaUser({ pointsBalance: 100 });
    await applyPullOutcome(user._id, { item: items.epic, rarity: 'epic', pointsCost: 0 });

    const outcome = await applyPullOutcome(user._id, { item: items.epic, rarity: 'epic', pointsCost: 25 });

    expect(outcome).toEqual({ granted: true, duplicate: true, ticketsGranted: DUPLICATE_TICKETS.epic });
    const fresh = await User.findById(user._id);
    expect(fresh.purchasedItems).toHaveLength(1);
    expect(fresh.gachaTickets).toBe(DUPLICATE_TICKETS.epic);
    expect(fresh.pointsBalance).toBe(75);
  });

  test('a free pull (cost 0) works with an empty points balance', async () => {
    const user = await createGachaUser({ pointsBalance: 0 });

    const outcome = await applyPullOutcome(user._id, { item: items.common, rarity: 'common', pointsCost: 0 });

    expect(outcome.granted).toBe(true);
  });

  test('refuses when the balance is too low and changes nothing', async () => {
    const user = await createGachaUser({ pointsBalance: 10 });

    const outcome = await applyPullOutcome(user._id, { item: items.common, rarity: 'common', pointsCost: 25 });

    expect(outcome).toEqual({ granted: false, reason: GachaFailure.InsufficientPoints });
    const fresh = await User.findById(user._id);
    expect(fresh.pointsBalance).toBe(10);
    expect(fresh.purchasedItems).toHaveLength(0);
  });

  test('guest accounts can never receive a pull', async () => {
    const guest = await createGuestUser();

    const outcome = await applyPullOutcome(guest._id, { item: items.common, rarity: 'common', pointsCost: 0 });

    expect(outcome).toEqual({ granted: false, reason: GachaFailure.UserNotFound });
  });

  test('concurrent pulls of the same new item never grant it twice or overspend', async () => {
    const user = await createGachaUser({ pointsBalance: 50 });

    const outcomes = await Promise.all([
      applyPullOutcome(user._id, { item: items.rare, rarity: 'rare', pointsCost: 25 }),
      applyPullOutcome(user._id, { item: items.rare, rarity: 'rare', pointsCost: 25 }),
    ]);

    expect(outcomes.every(outcome => outcome.granted)).toBe(true);
    const fresh = await User.findById(user._id);
    expect(fresh.purchasedItems).toHaveLength(1);
    expect(fresh.gachaTickets).toBe(DUPLICATE_TICKETS.rare);
    expect(fresh.pointsBalance).toBe(0);
  });
});

describe('applyTicketRedemption', () => {
  test('spends tickets and grants the chosen item', async () => {
    const user = await createGachaUser({ gachaTickets: 20 });

    const outcome = await applyTicketRedemption(user._id, items.rare, 15);

    expect(outcome).toEqual({ granted: true });
    const fresh = await User.findById(user._id);
    expect(fresh.gachaTickets).toBe(5);
    expect(fresh.purchasedItems.map(p => p.item.toString())).toEqual([items.rare._id.toString()]);
  });

  test('refuses when the member has too few tickets', async () => {
    const user = await createGachaUser({ gachaTickets: 3 });

    const outcome = await applyTicketRedemption(user._id, items.rare, 15);

    expect(outcome).toEqual({ granted: false, reason: GachaFailure.InsufficientTickets });
    expect((await User.findById(user._id)).gachaTickets).toBe(3);
  });

  test('refuses an item the member already owns and keeps the tickets', async () => {
    const user = await createGachaUser({ gachaTickets: 20 });
    await applyPullOutcome(user._id, { item: items.rare, rarity: 'rare', pointsCost: 0 });

    const outcome = await applyTicketRedemption(user._id, items.rare, 15);

    expect(outcome).toEqual({ granted: false, reason: GachaFailure.AlreadyOwned });
    expect((await User.findById(user._id)).gachaTickets).toBe(20);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/utils/gachaGrantService.test.js`
Expected: FAIL with "Cannot find module './gachaGrantService'".

- [ ] **Step 4: Write the implementation**

`server/src/utils/gachaGrantService.js`:

```js
// Applies a rolled pull to a member in one guarded update, the same approach shopService.js uses
// for purchases: the update's filter carries every precondition, so concurrent requests cannot
// overspend the balance or hand out the same item twice.

const User = require('../models/User');
const { DUPLICATE_TICKETS } = require('./gachaConfig');
const { GachaFailure } = require('./gachaFailure');

// Ownership can change between the read that decides "new vs duplicate" and the write, if the
// same member has two pulls in flight. The guarded write then matches nothing and we re-decide.
const MAX_ATTEMPTS = 3;

async function userOwnsItem(userId, itemId) {
  return Boolean(await User.exists({ _id: userId, 'purchasedItems.item': itemId }));
}

function baseGuard(userId, pointsCost) {
  const guard = { _id: userId, isGuest: { $ne: true } };
  if (pointsCost > 0) {
    guard.pointsBalance = { $gte: pointsCost };
  }
  return guard;
}

function grantNewItem(userId, item, pointsCost) {
  return User.findOneAndUpdate(
    { ...baseGuard(userId, pointsCost), 'purchasedItems.item': { $ne: item._id } },
    {
      $inc: { pointsBalance: -pointsCost },
      $push: { purchasedItems: { item: item._id } },
    },
    { projection: { _id: 1 } }
  );
}

function grantTickets(userId, item, pointsCost, tickets) {
  return User.findOneAndUpdate(
    { ...baseGuard(userId, pointsCost), 'purchasedItems.item': item._id },
    { $inc: { pointsBalance: -pointsCost, gachaTickets: tickets } },
    { projection: { _id: 1 } }
  );
}

// Only runs after a guarded update matched nothing, to report which guard failed. Returns null when
// the guards all hold, meaning ownership changed mid-flight and the caller should retry.
async function diagnosePullFailure(userId, pointsCost) {
  const user = await User.findById(userId).select('pointsBalance isGuest');
  if (!user || user.isGuest) {
    return GachaFailure.UserNotFound;
  }
  if (pointsCost > 0 && user.pointsBalance < pointsCost) {
    return GachaFailure.InsufficientPoints;
  }
  return null;
}

// `item` is the rolled ShopItem, `rarity` its rarity on the banner, `pointsCost` 0 for a free pull.
// Returns { granted: true, duplicate, ticketsGranted } or { granted: false, reason }.
async function applyPullOutcome(userId, { item, rarity, pointsCost }) {
  const tickets = DUPLICATE_TICKETS[rarity];

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const duplicate = await userOwnsItem(userId, item._id);
    const updated = duplicate
      ? await grantTickets(userId, item, pointsCost, tickets)
      : await grantNewItem(userId, item, pointsCost);

    if (updated) {
      return { granted: true, duplicate, ticketsGranted: duplicate ? tickets : 0 };
    }

    const reason = await diagnosePullFailure(userId, pointsCost);
    if (reason) {
      return { granted: false, reason };
    }
  }

  return { granted: false, reason: GachaFailure.Contention };
}

// Spends `ticketCost` tickets to grant `item`. A member can never redeem for something they own.
async function applyTicketRedemption(userId, item, ticketCost) {
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      isGuest: { $ne: true },
      gachaTickets: { $gte: ticketCost },
      'purchasedItems.item': { $ne: item._id },
    },
    {
      $inc: { gachaTickets: -ticketCost },
      $push: { purchasedItems: { item: item._id } },
    },
    { projection: { _id: 1 } }
  );

  if (updated) {
    return { granted: true };
  }

  const user = await User.findById(userId).select('gachaTickets purchasedItems isGuest');
  if (!user || user.isGuest) {
    return { granted: false, reason: GachaFailure.UserNotFound };
  }
  const owns = user.purchasedItems.some(p => p.item.toString() === item._id.toString());
  return { granted: false, reason: owns ? GachaFailure.AlreadyOwned : GachaFailure.InsufficientTickets };
}

module.exports = { applyPullOutcome, applyTicketRedemption };
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/utils/gachaGrantService.test.js`
Expected: PASS, 9 tests.

- [ ] **Step 6: Commit**

```bash
git add server/src/utils/gachaFailure.js server/src/utils/gachaTestFixtures.js server/src/utils/gachaGrantService.js server/src/utils/gachaGrantService.test.js
git commit -m "feat: add guarded gacha grant service with fixtures"
```

---

## Task 6: Gacha service (banner, member state, pulls, redemption, claim counts)

**Files:**
- Create: `server/src/utils/gachaService.js`
- Test: `server/src/utils/gachaService.test.js`

- [ ] **Step 1: Write the failing test**

`server/src/utils/gachaService.test.js`:

```js
const mongoose = require('mongoose');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await require('../models/GachaPull').init();
});

afterAll(async () => {
  await mongoose.connection.close();
});

const User = require('../models/User');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const {
  getActiveBanner,
  getUpcomingBanner,
  getMemberState,
  claimFreePull,
  buyPull,
  redeemForItem,
  getClaimCounts,
} = require('./gachaService');
const { GachaFailure } = require('./gachaFailure');
const { PAID_PULL_COST, DUPLICATE_TICKETS, TICKET_REDEEM_COST } = require('./gachaConfig');
const {
  DAY_MS,
  testClock,
  createGachaUser,
  createGuestUser,
  createGachaBanner,
  cleanupGachaFixtures,
} = require('./gachaTestFixtures');

const clock = testClock(2);
const { now } = clock;
let banner;
let items;

// Rolls land on the item in this position among [common, rare, epic] for a single-item-per-rarity banner.
const rngFor = rarity => {
  const roll = { common: 0.1, rare: 0.8, epic: 0.99 }[rarity];
  return () => roll;
};

beforeEach(async () => {
  ({ banner, items } = await createGachaBanner(clock));
});

afterEach(cleanupGachaFixtures);

describe('banner lookup', () => {
  test('finds the banner running at the given time', async () => {
    const active = await getActiveBanner(now);
    expect(active.key).toBe(banner.key);
    expect(active.items).toHaveLength(3);
    expect(active.items[0].item.name).toMatch(/^test-gacha-item/);
  });

  test('finds nothing outside the banner window', async () => {
    const after = new Date(clock.endsAt.getTime() + 1000);
    expect(await getActiveBanner(after)).toBeNull();
  });

  test('finds the next banner that has not started yet', async () => {
    const before = new Date(clock.startsAt.getTime() - DAY_MS);
    const upcoming = await getUpcomingBanner(before);
    expect(upcoming.key).toBe(banner.key);
  });
});

describe('claimFreePull', () => {
  test('grants an item and records the claim', async () => {
    const user = await createGachaUser();

    const result = await claimFreePull(user._id, { now, rng: rngFor('rare') });

    expect(result.ok).toBe(true);
    expect(result.result.rarity).toBe('rare');
    expect(result.result.item._id.toString()).toBe(items.rare._id.toString());
    expect(result.result.duplicate).toBe(false);
    expect(await GachaPull.countDocuments({ user: user._id, kind: 'free' })).toBe(1);
    expect((await User.findById(user._id)).pointsBalance).toBe(100);
  });

  test('allows only one free pull per club day', async () => {
    const user = await createGachaUser();
    await claimFreePull(user._id, { now, rng: rngFor('common') });

    const second = await claimFreePull(user._id, { now, rng: rngFor('common') });

    expect(second).toEqual({ ok: false, reason: GachaFailure.AlreadyClaimed });
    expect(await GachaPull.countDocuments({ user: user._id, kind: 'free' })).toBe(1);
  });

  test('two simultaneous claims grant exactly one', async () => {
    const user = await createGachaUser();

    const results = await Promise.all([
      claimFreePull(user._id, { now, rng: rngFor('common') }),
      claimFreePull(user._id, { now, rng: rngFor('common') }),
    ]);

    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(await GachaPull.countDocuments({ user: user._id, kind: 'free' })).toBe(1);
  });

  test('renews the next club day', async () => {
    const user = await createGachaUser();
    await claimFreePull(user._id, { now, rng: rngFor('common') });

    const tomorrow = new Date(now.getTime() + DAY_MS);
    const next = await claimFreePull(user._id, { now: tomorrow, rng: rngFor('rare') });

    expect(next.ok).toBe(true);
  });

  test('a duplicate gives tickets', async () => {
    const user = await createGachaUser();
    await claimFreePull(user._id, { now, rng: rngFor('common') });

    const tomorrow = new Date(now.getTime() + DAY_MS);
    const second = await claimFreePull(user._id, { now: tomorrow, rng: rngFor('common') });

    expect(second.result.duplicate).toBe(true);
    expect(second.result.ticketsGranted).toBe(DUPLICATE_TICKETS.common);
    expect((await User.findById(user._id)).gachaTickets).toBe(DUPLICATE_TICKETS.common);
  });

  test('fails when no banner is running and does not use up the day', async () => {
    const user = await createGachaUser();
    const after = new Date(clock.endsAt.getTime() + 1000);

    const result = await claimFreePull(user._id, { now: after, rng: rngFor('common') });

    expect(result).toEqual({ ok: false, reason: GachaFailure.NoActiveBanner });
    expect(await GachaPull.countDocuments({ user: user._id })).toBe(0);
  });

  test('a guest account is refused and leaves no claim behind', async () => {
    const guest = await createGuestUser();

    const result = await claimFreePull(guest._id, { now, rng: rngFor('common') });

    expect(result).toEqual({ ok: false, reason: GachaFailure.UserNotFound });
    expect(await GachaPull.countDocuments({ user: guest._id })).toBe(0);
  });
});

describe('buyPull', () => {
  test('charges points, grants the item and writes a ledger row', async () => {
    const user = await createGachaUser({ pointsBalance: 100 });

    const result = await buyPull(user._id, { now, rng: rngFor('epic') });

    expect(result.ok).toBe(true);
    expect((await User.findById(user._id)).pointsBalance).toBe(100 - PAID_PULL_COST);
    const ledger = await PointTransaction.find({ user: user._id, type: 'gacha_pull' });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(-PAID_PULL_COST);
    expect(ledger[0].metadata.itemId.toString()).toBe(items.epic._id.toString());
    expect(await GachaPull.countDocuments({ user: user._id, kind: 'paid' })).toBe(1);
  });

  test('can be repeated as many times as points allow', async () => {
    const user = await createGachaUser({ pointsBalance: PAID_PULL_COST * 2 });

    const first = await buyPull(user._id, { now, rng: rngFor('common') });
    const second = await buyPull(user._id, { now, rng: rngFor('rare') });
    const third = await buyPull(user._id, { now, rng: rngFor('epic') });

    expect([first.ok, second.ok, third.ok]).toEqual([true, true, false]);
    expect(third.reason).toBe(GachaFailure.InsufficientPoints);
  });

  test('a refused pull costs nothing and leaves no ledger row', async () => {
    const user = await createGachaUser({ pointsBalance: PAID_PULL_COST - 1 });

    const result = await buyPull(user._id, { now, rng: rngFor('common') });

    expect(result).toEqual({ ok: false, reason: GachaFailure.InsufficientPoints });
    expect((await User.findById(user._id)).pointsBalance).toBe(PAID_PULL_COST - 1);
    expect(await PointTransaction.countDocuments({ user: user._id, type: 'gacha_pull' })).toBe(0);
  });

  test('fails when no banner is running', async () => {
    const user = await createGachaUser();
    const after = new Date(clock.endsAt.getTime() + 1000);

    expect(await buyPull(user._id, { now: after })).toEqual({ ok: false, reason: GachaFailure.NoActiveBanner });
  });
});

describe('redeemForItem', () => {
  test('spends tickets for the chosen banner item', async () => {
    const user = await createGachaUser({ gachaTickets: 20 });

    const result = await redeemForItem(user._id, items.rare._id, { now });

    expect(result.ok).toBe(true);
    expect(result.result.ticketsSpent).toBe(TICKET_REDEEM_COST.rare);
    const fresh = await User.findById(user._id);
    expect(fresh.gachaTickets).toBe(20 - TICKET_REDEEM_COST.rare);
    expect(fresh.purchasedItems).toHaveLength(1);
    expect(await GachaPull.countDocuments({ user: user._id, kind: 'ticket' })).toBe(1);
  });

  test('refuses an item that is not on the current banner', async () => {
    const user = await createGachaUser({ gachaTickets: 100 });

    const result = await redeemForItem(user._id, new mongoose.Types.ObjectId(), { now });

    expect(result).toEqual({ ok: false, reason: GachaFailure.ItemNotOnBanner });
  });

  test('refuses once the banner has ended', async () => {
    const user = await createGachaUser({ gachaTickets: 100 });
    const after = new Date(clock.endsAt.getTime() + 1000);

    const result = await redeemForItem(user._id, items.rare._id, { now: after });

    expect(result).toEqual({ ok: false, reason: GachaFailure.NoActiveBanner });
  });

  test('tickets carry over: they are untouched by a banner ending', async () => {
    const user = await createGachaUser({ gachaTickets: 7 });

    expect((await User.findById(user._id)).gachaTickets).toBe(7);
  });
});

describe('getMemberState', () => {
  test('reports balances, ownership and an available free pull', async () => {
    const user = await createGachaUser({ pointsBalance: 40, gachaTickets: 2 });

    const state = await getMemberState(user._id, banner, now);

    expect(state.pointsBalance).toBe(40);
    expect(state.tickets).toBe(2);
    expect(state.freePullAvailable).toBe(true);
    expect(state.ownedItemIds).toEqual([]);
    expect(state.nextFreePullAt.toISOString()).toBe('2092-01-06T05:00:00.000Z');
  });

  test('shows the free pull as used after claiming', async () => {
    const user = await createGachaUser();
    await claimFreePull(user._id, { now, rng: rngFor('common') });

    const state = await getMemberState(user._id, banner, now);

    expect(state.freePullAvailable).toBe(false);
    expect(state.ownedItemIds).toEqual([items.common._id.toString()]);
  });

  test('has no free pull when there is no banner', async () => {
    const user = await createGachaUser();

    const state = await getMemberState(user._id, null, now);

    expect(state.freePullAvailable).toBe(false);
  });
});

describe('getClaimCounts', () => {
  test('counts distinct members per day and per week', async () => {
    const [a, b] = [await createGachaUser(), await createGachaUser()];
    await claimFreePull(a._id, { now, rng: rngFor('common') });
    await claimFreePull(b._id, { now, rng: rngFor('common') });
    const tomorrow = new Date(now.getTime() + DAY_MS);
    await claimFreePull(a._id, { now: tomorrow, rng: rngFor('rare') });

    const counts = await getClaimCounts({ days: 3, now: tomorrow });

    // 5 Jan 2092 is a Saturday and 6 Jan a Sunday, so both days fall in the week starting Monday 31 Dec 2091.
    expect(counts.daily).toEqual([
      { day: '2092-01-05', members: 2 },
      { day: '2092-01-06', members: 1 },
    ]);
    expect(counts.weekly).toEqual([{ weekStart: '2091-12-31', members: 2 }]);
  });

  test('ignores paid and ticket pulls', async () => {
    const user = await createGachaUser({ gachaTickets: 20 });
    await buyPull(user._id, { now, rng: rngFor('common') });
    await redeemForItem(user._id, items.rare._id, { now });

    const counts = await getClaimCounts({ days: 3, now });

    expect(counts.daily).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/utils/gachaService.test.js`
Expected: FAIL with "Cannot find module './gachaService'".

- [ ] **Step 3: Write the implementation**

`server/src/utils/gachaService.js`:

```js
// Orchestrates the gacha: banner lookup, member state, free and paid pulls, ticket redemption and
// the maintainer claim counts. HTTP concerns live in routes/gacha.js; money-and-ownership writes
// live in gachaGrantService.js.

const User = require('../models/User');
const GachaBanner = require('../models/GachaBanner');
const GachaPull = require('../models/GachaPull');
const PointTransaction = require('../models/PointTransaction');
const { PAID_PULL_COST, TICKET_REDEEM_COST } = require('./gachaConfig');
const { clubDayKey, nextClubMidnight } = require('./clubDay');
const { rollFromBanner } = require('./gachaRoll');
const { applyPullOutcome, applyTicketRedemption } = require('./gachaGrantService');
const { GachaFailure } = require('./gachaFailure');
const { getWeekStart } = require('./weekWindow');

const DUPLICATE_KEY_ERROR = 11000;
const DAY_MS = 24 * 60 * 60 * 1000;

const failure = reason => ({ ok: false, reason });
const success = result => ({ ok: true, result });

// The pull has already committed by the time bookkeeping runs, so a failed insert is logged rather
// than reported to the member as a failed pull (same stance as shopService's recordPurchaseInLedger).
async function logOnFailure(description, write) {
  try {
    await write();
  } catch (err) {
    console.error(`Gacha bookkeeping failed (${description}):`, err);
  }
}

function toClientItem(item) {
  return {
    _id: item._id,
    name: item.name,
    description: item.description,
    category: item.category,
    value: item.value,
    tier: item.tier,
  };
}

function getActiveBanner(now = new Date()) {
  return GachaBanner.findOne({ startsAt: { $lte: now }, endsAt: { $gt: now } })
    .sort({ startsAt: -1 })
    .populate('items.item');
}

function getUpcomingBanner(now = new Date()) {
  return GachaBanner.findOne({ startsAt: { $gt: now } })
    .sort({ startsAt: 1 })
    .select('key name startsAt endsAt')
    .lean();
}

async function getMemberState(userId, banner, now = new Date()) {
  const user = await User.findById(userId).select('pointsBalance gachaTickets purchasedItems.item').lean();
  if (!user) {
    return null;
  }

  const claimedToday = banner
    ? Boolean(await GachaPull.exists({ user: userId, kind: 'free', freeDayKey: clubDayKey(now) }))
    : false;

  return {
    pointsBalance: user.pointsBalance,
    tickets: user.gachaTickets ?? 0,
    freePullAvailable: Boolean(banner) && !claimedToday,
    nextFreePullAt: nextClubMidnight(now),
    ownedItemIds: user.purchasedItems.map(entry => entry.item.toString()),
  };
}

function pullResult(item, rarity, outcome) {
  return {
    item: toClientItem(item),
    rarity,
    duplicate: outcome.duplicate,
    ticketsGranted: outcome.ticketsGranted,
    ticketsSpent: 0,
  };
}

// The pull row is inserted first as a reservation: its unique index is what stops a second claim for
// the same club day, even from two devices at once. It is deleted again if the grant fails, so a
// failed pull never costs the member their free pull.
async function reserveFreePull(userId, banner, item, rarity, now) {
  try {
    return await GachaPull.create({
      user: userId,
      banner: banner._id,
      item: item._id,
      rarity,
      kind: 'free',
      freeDayKey: clubDayKey(now),
    });
  } catch (err) {
    if (err.code === DUPLICATE_KEY_ERROR) {
      return null;
    }
    throw err;
  }
}

async function claimFreePull(userId, { now = new Date(), rng = Math.random } = {}) {
  const banner = await getActiveBanner(now);
  if (!banner) {
    return failure(GachaFailure.NoActiveBanner);
  }

  const { item, rarity } = rollFromBanner(banner, rng);
  const reservation = await reserveFreePull(userId, banner, item, rarity, now);
  if (!reservation) {
    return failure(GachaFailure.AlreadyClaimed);
  }

  let outcome;
  try {
    outcome = await applyPullOutcome(userId, { item, rarity, pointsCost: 0 });
  } catch (err) {
    await GachaPull.deleteOne({ _id: reservation._id });
    throw err;
  }

  if (!outcome.granted) {
    await GachaPull.deleteOne({ _id: reservation._id });
    return failure(outcome.reason);
  }

  await logOnFailure('free pull outcome', () => GachaPull.updateOne(
    { _id: reservation._id },
    { $set: { duplicate: outcome.duplicate, ticketsGranted: outcome.ticketsGranted } }
  ));
  return success(pullResult(item, rarity, outcome));
}

async function buyPull(userId, { now = new Date(), rng = Math.random } = {}) {
  const banner = await getActiveBanner(now);
  if (!banner) {
    return failure(GachaFailure.NoActiveBanner);
  }

  const { item, rarity } = rollFromBanner(banner, rng);
  const outcome = await applyPullOutcome(userId, { item, rarity, pointsCost: PAID_PULL_COST });
  if (!outcome.granted) {
    return failure(outcome.reason);
  }

  await logOnFailure('paid pull ledger row', () => PointTransaction.create({
    user: userId,
    type: 'gacha_pull',
    amount: -PAID_PULL_COST,
    metadata: { itemId: item._id },
  }));
  await logOnFailure('paid pull record', () => GachaPull.create({
    user: userId,
    banner: banner._id,
    item: item._id,
    rarity,
    kind: 'paid',
    pointsSpent: PAID_PULL_COST,
    duplicate: outcome.duplicate,
    ticketsGranted: outcome.ticketsGranted,
  }));
  return success(pullResult(item, rarity, outcome));
}

async function redeemForItem(userId, itemId, { now = new Date() } = {}) {
  const banner = await getActiveBanner(now);
  if (!banner) {
    return failure(GachaFailure.NoActiveBanner);
  }

  const entry = banner.items.find(candidate => candidate.item._id.toString() === itemId.toString());
  if (!entry) {
    return failure(GachaFailure.ItemNotOnBanner);
  }

  const ticketCost = TICKET_REDEEM_COST[entry.rarity];
  const outcome = await applyTicketRedemption(userId, entry.item, ticketCost);
  if (!outcome.granted) {
    return failure(outcome.reason);
  }

  await logOnFailure('ticket redemption record', () => GachaPull.create({
    user: userId,
    banner: banner._id,
    item: entry.item._id,
    rarity: entry.rarity,
    kind: 'ticket',
    ticketsSpent: ticketCost,
  }));
  return success({
    item: toClientItem(entry.item),
    rarity: entry.rarity,
    duplicate: false,
    ticketsGranted: 0,
    ticketsSpent: ticketCost,
  });
}

function weekStartOf(dayKey) {
  return getWeekStart(new Date(`${dayKey}T00:00:00.000Z`)).toISOString().slice(0, 10);
}

function addMember(groups, key, userId) {
  if (!groups.has(key)) {
    groups.set(key, new Set());
  }
  groups.get(key).add(userId.toString());
}

function toSortedCounts(groups, keyName) {
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, members]) => ({ [keyName]: key, members: members.size }));
}

// Distinct members who claimed a free pull, per club day and per Monday-start week. Guests never
// appear because they cannot be granted a pull (see gachaGrantService.js).
async function getClaimCounts({ days = 14, now = new Date() } = {}) {
  const sinceKey = clubDayKey(new Date(now.getTime() - (days - 1) * DAY_MS));
  const rows = await GachaPull.find({ kind: 'free', freeDayKey: { $gte: sinceKey } })
    .select('user freeDayKey')
    .lean();

  const perDay = new Map();
  const perWeek = new Map();
  for (const row of rows) {
    addMember(perDay, row.freeDayKey, row.user);
    addMember(perWeek, weekStartOf(row.freeDayKey), row.user);
  }

  return { daily: toSortedCounts(perDay, 'day'), weekly: toSortedCounts(perWeek, 'weekStart') };
}

module.exports = {
  getActiveBanner,
  getUpcomingBanner,
  getMemberState,
  claimFreePull,
  buyPull,
  redeemForItem,
  getClaimCounts,
  toClientItem,
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/utils/gachaService.test.js`
Expected: PASS, 23 tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/utils/gachaService.js server/src/utils/gachaService.test.js
git commit -m "feat: add gacha service for pulls, tickets, member state and claim counts"
```

---

## Task 7: HTTP routes and mounting

**Files:**
- Create: `server/src/routes/gacha.js`
- Modify: `server/src/server.js:93`
- Test: `server/src/routes/gacha.test.js`

Endpoints:

| Method and path | Auth | Purpose |
|-----------------|------|---------|
| `GET /api/gacha/banner` | optional | Banner, items, odds, costs, and member state when signed in (AC-1 to AC-4, AC-26) |
| `POST /api/gacha/pull/free` | required | Claim today's free pull (AC-5 to AC-8) |
| `POST /api/gacha/pull/paid` | required | Spend points on a pull (AC-9 to AC-12) |
| `POST /api/gacha/redeem` | required | Body `{ itemId }`; spend tickets (AC-17 to AC-20) |
| `GET /api/gacha/admin/claims` | admin | Claim counts (AC-24, AC-25, AC-27) |

- [ ] **Step 1: Write the failing test**

`server/src/routes/gacha.test.js`:

```js
const mongoose = require('mongoose');
const request = require('supertest');
const express = require('express');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
  await require('../models/GachaPull').init();
});

afterAll(async () => {
  await mongoose.connection.close();
});

const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { buildGachaRouter } = require('./gacha');
const { RARITY_ODDS, PAID_PULL_COST } = require('../utils/gachaConfig');
const {
  testClock,
  createGachaUser,
  createGachaBanner,
  cleanupGachaFixtures,
} = require('../utils/gachaTestFixtures');

const clock = testClock(3);
let app;
let banner;
let items;

function buildApp() {
  const a = express();
  a.use(express.json());
  a.use('/api/gacha', buildGachaRouter(() => clock.now));
  return a;
}

const auth = user => ({ Authorization: `Bearer ${generateToken(user._id)}` });

beforeEach(async () => {
  ({ banner, items } = await createGachaBanner(clock));
  app = buildApp();
});

afterEach(cleanupGachaFixtures);

describe('GET /api/gacha/banner', () => {
  test('signed-out visitors see the banner, items, odds and costs but no member state', async () => {
    const res = await request(app).get('/api/gacha/banner');

    expect(res.status).toBe(200);
    expect(res.body.data.banner.key).toBe(banner.key);
    expect(res.body.data.banner.items).toHaveLength(3);
    expect(res.body.data.banner.items[0]).toEqual(
      expect.objectContaining({ rarity: expect.any(String), item: expect.objectContaining({ name: expect.any(String) }) })
    );
    expect(res.body.data.odds).toEqual(RARITY_ODDS);
    expect(res.body.data.costs.paidPull).toBe(PAID_PULL_COST);
    expect(res.body.data.member).toBeNull();
  });

  test('a signed-in member also gets their balances and free-pull status', async () => {
    const user = await createGachaUser({ pointsBalance: 60, gachaTickets: 4 });

    const res = await request(app).get('/api/gacha/banner').set(auth(user));

    expect(res.body.data.member).toEqual(
      expect.objectContaining({ pointsBalance: 60, tickets: 4, freePullAvailable: true })
    );
  });

  test('reports no banner when none is running', async () => {
    const after = express();
    after.use('/api/gacha', buildGachaRouter(() => new Date(clock.endsAt.getTime() + 1000)));

    const res = await request(after).get('/api/gacha/banner');

    expect(res.status).toBe(200);
    expect(res.body.data.banner).toBeNull();
  });
});

describe('POST /api/gacha/pull/free', () => {
  test('requires sign-in', async () => {
    const res = await request(app).post('/api/gacha/pull/free');

    expect(res.status).toBe(401);
  });

  test('grants a pull and then refuses a second one the same day', async () => {
    const user = await createGachaUser();

    const first = await request(app).post('/api/gacha/pull/free').set(auth(user));
    const second = await request(app).post('/api/gacha/pull/free').set(auth(user));

    expect(first.status).toBe(200);
    expect(first.body.data.result.item.name).toMatch(/^test-gacha-item/);
    expect(first.body.data.member.freePullAvailable).toBe(false);
    expect(second.status).toBe(409);
  });
});

describe('POST /api/gacha/pull/paid', () => {
  test('charges points and returns the result', async () => {
    const user = await createGachaUser({ pointsBalance: 100 });

    const res = await request(app).post('/api/gacha/pull/paid').set(auth(user));

    expect(res.status).toBe(200);
    expect(res.body.data.member.pointsBalance).toBe(100 - PAID_PULL_COST);
  });

  test('says how many more points are needed when the balance is too low', async () => {
    const user = await createGachaUser({ pointsBalance: PAID_PULL_COST - 5 });

    const res = await request(app).post('/api/gacha/pull/paid').set(auth(user));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/5 more points/);
  });
});

describe('POST /api/gacha/redeem', () => {
  test('spends tickets for a banner item', async () => {
    const user = await createGachaUser({ gachaTickets: 50 });

    const res = await request(app)
      .post('/api/gacha/redeem')
      .set(auth(user))
      .send({ itemId: items.epic._id.toString() });

    expect(res.status).toBe(200);
    expect(res.body.data.result.item._id).toBe(items.epic._id.toString());
    expect(res.body.data.member.tickets).toBe(10);
  });

  test('rejects an invalid item id', async () => {
    const user = await createGachaUser({ gachaTickets: 50 });

    const res = await request(app).post('/api/gacha/redeem').set(auth(user)).send({ itemId: 'nope' });

    expect(res.status).toBe(400);
  });

  test('explains why an owned item cannot be redeemed', async () => {
    const user = await createGachaUser({ gachaTickets: 50 });
    const body = { itemId: items.common._id.toString() };
    await request(app).post('/api/gacha/redeem').set(auth(user)).send(body);

    const res = await request(app).post('/api/gacha/redeem').set(auth(user)).send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/already own/i);
  });
});

describe('GET /api/gacha/admin/claims', () => {
  test('is hidden from members who are not admins', async () => {
    const user = await createGachaUser();

    const res = await request(app).get('/api/gacha/admin/claims').set(auth(user));

    expect(res.status).toBe(403);
  });

  test('shows claim counts to admins', async () => {
    const admin = await createGachaUser({ isAdmin: true });
    await request(app).post('/api/gacha/pull/free').set(auth(admin));

    const res = await request(app).get('/api/gacha/admin/claims').set(auth(admin));

    expect(res.status).toBe(200);
    expect(res.body.data.daily).toEqual([{ day: '2093-01-05', members: 1 }]);
  });
});
```

(`testClock(3)` is 5 Jan 2093 17:00 UTC, which is the club day `2093-01-05`.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/routes/gacha.test.js`
Expected: FAIL with "Cannot find module './gacha'".

- [ ] **Step 3: Write the implementation**

`server/src/routes/gacha.js`:

```js
const express = require('express');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { validateMongoIdBody } = require('../middleware/validation');
const {
  getActiveBanner,
  getUpcomingBanner,
  getMemberState,
  claimFreePull,
  buyPull,
  redeemForItem,
  getClaimCounts,
  toClientItem,
} = require('../utils/gachaService');
const { GachaFailure } = require('../utils/gachaFailure');
const {
  RARITY_ODDS,
  PAID_PULL_COST,
  DUPLICATE_TICKETS,
  TICKET_REDEEM_COST,
} = require('../utils/gachaConfig');

// Every failure the service can report, mapped to what the member sees. Insufficient-points and
// insufficient-tickets messages are completed per request, because they say how many are missing.
const FAILURE_RESPONSES = {
  [GachaFailure.NoActiveBanner]: { status: 404, message: 'There is no banner running right now' },
  [GachaFailure.AlreadyClaimed]: { status: 409, message: "You've already claimed today's free pull" },
  [GachaFailure.ItemNotOnBanner]: { status: 404, message: 'That item is not on the current banner' },
  [GachaFailure.AlreadyOwned]: { status: 400, message: 'You already own this item' },
  [GachaFailure.UserNotFound]: { status: 404, message: 'User not found' },
  [GachaFailure.Contention]: { status: 409, message: 'That was a busy moment. Please try again.' },
};

function serializeBanner(banner) {
  return {
    _id: banner._id,
    key: banner.key,
    name: banner.name,
    startsAt: banner.startsAt,
    endsAt: banner.endsAt,
    items: banner.items.map(entry => ({ item: toClientItem(entry.item), rarity: entry.rarity })),
  };
}

function serializeMember(state) {
  return {
    pointsBalance: state.pointsBalance,
    tickets: state.tickets,
    freePullAvailable: state.freePullAvailable,
    nextFreePullAt: state.nextFreePullAt,
    ownedItemIds: state.ownedItemIds,
  };
}

function missingMessage(shortfall, unit) {
  return `You need ${shortfall} more ${unit} for that`;
}

function buildGachaRouter(getNow = () => new Date()) {
  const router = express.Router();

  // `ticketCost` is only needed (and only passed) for redemptions, to say how many tickets are missing.
  async function respondWithFailure(res, userId, reason, ticketCost = 0) {
    if (reason === GachaFailure.InsufficientPoints || reason === GachaFailure.InsufficientTickets) {
      const state = await getMemberState(userId, null, getNow());
      const isPoints = reason === GachaFailure.InsufficientPoints;
      const have = isPoints ? state.pointsBalance : state.tickets;
      const needed = isPoints ? PAID_PULL_COST : ticketCost;
      const unit = isPoints ? 'points' : 'tickets';
      return res.status(400).json({ success: false, message: missingMessage(needed - have, unit) });
    }
    const failure = FAILURE_RESPONSES[reason];
    return res.status(failure.status).json({ success: false, message: failure.message });
  }

  async function respondWithResult(res, userId, result, banner) {
    const member = await getMemberState(userId, banner ?? (await getActiveBanner(getNow())), getNow());
    return res.json({ success: true, data: { result, member: serializeMember(member) } });
  }

  // @route   GET /api/gacha/banner
  // @desc    The running banner with odds and costs; adds the member's state when signed in
  // @access  Public
  router.get('/banner', optionalAuth, async (req, res) => {
    try {
      const now = getNow();
      const banner = await getActiveBanner(now);
      const member = req.user && !req.user.isGuest ? await getMemberState(req.user._id, banner, now) : null;
      const upcoming = banner ? null : await getUpcomingBanner(now);

      res.json({
        success: true,
        data: {
          banner: banner ? serializeBanner(banner) : null,
          nextBanner: upcoming ? { name: upcoming.name, startsAt: upcoming.startsAt } : null,
          odds: RARITY_ODDS,
          costs: {
            paidPull: PAID_PULL_COST,
            duplicateTickets: DUPLICATE_TICKETS,
            ticketRedeem: TICKET_REDEEM_COST,
          },
          member: member ? serializeMember(member) : null,
        },
      });
    } catch (err) {
      console.error('Get gacha banner error:', err);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  // @route   POST /api/gacha/pull/free
  router.post('/pull/free', authenticateToken, async (req, res) => {
    try {
      const outcome = await claimFreePull(req.user._id, { now: getNow() });
      if (!outcome.ok) {
        return respondWithFailure(res, req.user._id, outcome.reason);
      }
      return respondWithResult(res, req.user._id, outcome.result);
    } catch (err) {
      console.error('Free gacha pull error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  // @route   POST /api/gacha/pull/paid
  router.post('/pull/paid', authenticateToken, async (req, res) => {
    try {
      const outcome = await buyPull(req.user._id, { now: getNow() });
      if (!outcome.ok) {
        return respondWithFailure(res, req.user._id, outcome.reason);
      }
      return respondWithResult(res, req.user._id, outcome.result);
    } catch (err) {
      console.error('Paid gacha pull error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  // @route   POST /api/gacha/redeem   body: { itemId }
  router.post('/redeem', authenticateToken, validateMongoIdBody('itemId'), async (req, res) => {
    try {
      const outcome = await redeemForItem(req.user._id, req.body.itemId, { now: getNow() });
      if (!outcome.ok) {
        const banner = await getActiveBanner(getNow());
        const entry = banner?.items.find(e => e.item._id.toString() === req.body.itemId);
        const ticketCost = entry ? TICKET_REDEEM_COST[entry.rarity] : 0;
        return respondWithFailure(res, req.user._id, outcome.reason, ticketCost);
      }
      return respondWithResult(res, req.user._id, outcome.result);
    } catch (err) {
      console.error('Gacha redeem error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  // @route   GET /api/gacha/admin/claims
  // @desc    Distinct members who claimed a free pull per club day and per week
  // @access  Admin only
  router.get('/admin/claims', authenticateToken, async (req, res) => {
    try {
      if (!req.user.isAdmin) {
        return res.status(403).json({ success: false, message: 'Admin only' });
      }
      const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 90);
      const counts = await getClaimCounts({ days, now: getNow() });
      return res.json({ success: true, data: counts });
    } catch (err) {
      console.error('Gacha claim counts error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  return router;
}

module.exports = buildGachaRouter();
module.exports.buildGachaRouter = buildGachaRouter;
```

Edit `server/src/server.js`: next to the other route requires add `const gachaRoutes = require('./routes/gacha');`, and after line 93 (`app.use('/api/shop', ...)`) add:

```js
app.use('/api/gacha', gachaRoutes);
```

(No `authenticateToken` at the mount: the public banner route must work signed out, and each write route applies it itself.)

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/routes/gacha.test.js`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/routes/gacha.js server/src/routes/gacha.test.js server/src/server.js
git commit -m "feat: add gacha routes for banner, free and paid pulls, ticket redemption and claim counts"
```

---

## Task 8: Launch banner data and the seeder

Banner definitions live in code (decision from the PRD: developer-seeded). The launch banner uses emoji icons and text titles only, so it needs no new CSS or art; swap in real items by editing this file before `startsAt`.

**Files:**
- Create: `server/src/data/gachaBanners.js`, `server/src/utils/gachaBannerSeeder.js`, `server/scripts/seedGachaBanners.js`
- Modify: `server/package.json:11`
- Test: `server/src/data/gachaBanners.test.js`, `server/src/utils/gachaBannerSeeder.test.js`

- [ ] **Step 1: Write the failing tests**

`server/src/data/gachaBanners.test.js`:

```js
const { GACHA_BANNERS } = require('./gachaBanners');
const { SHOP_CATALOG } = require('./shopCatalog');
const { FLAIR_CATEGORIES } = require('./flairCategories');
const { RARITIES } = require('../utils/gachaConfig');

const allItems = GACHA_BANNERS.flatMap(banner => banner.items.map(item => ({ banner, item })));

describe('GACHA_BANNERS', () => {
  test('banner keys are unique', () => {
    const keys = GACHA_BANNERS.map(banner => banner.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test.each(GACHA_BANNERS.map(banner => [banner.key, banner]))('%s ends after it starts', (_key, banner) => {
    expect(new Date(banner.endsAt).getTime()).toBeGreaterThan(new Date(banner.startsAt).getTime());
  });

  test.each(GACHA_BANNERS.map(banner => [banner.key, banner]))('%s has at least one item of every rarity', (_key, banner) => {
    for (const rarity of RARITIES) {
      expect(banner.items.some(item => item.rarity === rarity)).toBe(true);
    }
  });

  test('item keys are unique within a banner', () => {
    for (const banner of GACHA_BANNERS) {
      const keys = banner.items.map(item => item.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  test('every item uses a real flair category', () => {
    for (const { item } of allItems) {
      expect(FLAIR_CATEGORIES).toContain(item.category);
    }
  });

  test('no gacha item reuses a name or value from the shop catalog or another gacha item', () => {
    const taken = new Set(SHOP_CATALOG.flatMap(item => [`name:${item.name}`, `value:${item.category}:${item.value}`]));
    for (const { item } of allItems) {
      expect(taken.has(`name:${item.name}`)).toBe(false);
      expect(taken.has(`value:${item.category}:${item.value}`)).toBe(false);
      taken.add(`name:${item.name}`);
      taken.add(`value:${item.category}:${item.value}`);
    }
  });
});
```

`server/src/utils/gachaBannerSeeder.test.js`:

```js
const mongoose = require('mongoose');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mahjong-test');
});

afterAll(async () => {
  await mongoose.connection.close();
});

const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const { seedGachaBanners } = require('./gachaBannerSeeder');

const testBanner = {
  key: 'test-gacha-seeder-banner',
  name: 'Seeder Test',
  startsAt: '2094-01-01T05:00:00.000Z',
  endsAt: '2094-01-15T05:00:00.000Z',
  items: [
    { key: 'a', name: 'test-gacha-seeder-a', description: 'A', category: 'title', value: 'test-gacha-seeder-value-a', rarity: 'common' },
    { key: 'b', name: 'test-gacha-seeder-b', description: 'B', category: 'title', value: 'test-gacha-seeder-value-b', rarity: 'rare' },
    { key: 'c', name: 'test-gacha-seeder-c', description: 'C', category: 'title', value: 'test-gacha-seeder-value-c', rarity: 'epic' },
  ],
};

async function cleanup() {
  await GachaBanner.deleteMany({ key: testBanner.key });
  await ShopItem.deleteMany({ sourceKey: /^gacha:test-gacha-seeder-banner:/ });
}

beforeEach(cleanup);
afterAll(cleanup);

describe('seedGachaBanners', () => {
  test('creates gacha-only items and a banner that points at them', async () => {
    await seedGachaBanners([testBanner]);

    const banner = await GachaBanner.findOne({ key: testBanner.key });
    expect(banner.items).toHaveLength(3);
    const items = await ShopItem.find({ sourceKey: /^gacha:test-gacha-seeder-banner:/ });
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.acquisition).toBe('gacha');
      expect(item.cost).toBe(0);
      expect(item.isActive).toBe(true);
    }
    expect(items.find(i => i.name === 'test-gacha-seeder-c').tier).toBe('premium');
  });

  test('is safe to run twice and never changes an existing item value', async () => {
    await seedGachaBanners([testBanner]);
    const renamed = { ...testBanner, items: testBanner.items.map(i => ({ ...i, value: `${i.value}-changed` })) };

    await seedGachaBanners([renamed]);

    expect(await ShopItem.countDocuments({ sourceKey: /^gacha:test-gacha-seeder-banner:/ })).toBe(3);
    const item = await ShopItem.findOne({ sourceKey: 'gacha:test-gacha-seeder-banner:a' });
    expect(item.value).toBe('test-gacha-seeder-value-a');
    expect(await GachaBanner.countDocuments({ key: testBanner.key })).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/data/gachaBanners.test.js src/utils/gachaBannerSeeder.test.js`
Expected: FAIL with "Cannot find module './gachaBanners'" and "Cannot find module './gachaBannerSeeder'".

- [ ] **Step 3: Write the implementation**

`server/src/data/gachaBanners.js`:

```js
// Single source of truth for gacha banners. Developer-seeded: edit this file, then run
// `npm run seed:gacha`. An item's `value` is copied onto a member's equipped flair at equip time, so
// it must never change once a banner has gone live. Edit a banner's item list only before `startsAt`:
// re-seeding a live banner changes its pool and therefore its odds.
//
// The launch banner uses emoji icons and text titles so it needs no new CSS. Replace or extend its
// items with real art before launch (plans/limited-flair-gacha/prd.md, OQ-5); dates are OQ-4.

const GACHA_BANNERS = [
  {
    key: 'winter-lanterns-2027',
    name: 'Winter Lanterns',
    // Midnight club time (America/New_York, UTC-5 in winter) on 4 Jan and 18 Jan 2027.
    startsAt: '2027-01-04T05:00:00.000Z',
    endsAt: '2027-01-18T05:00:00.000Z',
    items: [
      { key: 'red-envelope', name: 'Red Envelope', description: 'A lucky New Year envelope', category: 'nameIcon', value: '🧧', rarity: 'common' },
      { key: 'carp-streamer', name: 'Carp Streamer', description: 'A koinobori flying in the cold wind', category: 'nameIcon', value: '🎏', rarity: 'common' },
      { key: 'lantern-keeper', name: 'Lantern Keeper', description: 'Tends the lights through the longest nights', category: 'title', value: 'Lantern Keeper', rarity: 'common' },
      { key: 'moon-viewing', name: 'Moon Viewing', description: 'Tsukimi on a clear winter night', category: 'nameIcon', value: '🎑', rarity: 'rare' },
      { key: 'moon-rabbit', name: 'Moon Rabbit', description: 'Pounding mochi under the full moon', category: 'nameIcon', value: '🐇', rarity: 'rare' },
      { key: 'snowed-in-tenpai', name: 'Snowed-In Tenpai', description: 'One tile from winning, and nowhere to go', category: 'title', value: 'Snowed-In Tenpai', rarity: 'rare' },
      { key: 'moonlit-castle', name: 'Moonlit Castle', description: 'A fortress above the snow line', category: 'nameIcon', value: '🏯', rarity: 'epic' },
      { key: 'riichi-at-midnight', name: 'Riichi at Midnight', description: 'Declared as the lanterns went out', category: 'title', value: 'Riichi at Midnight', rarity: 'epic' },
    ],
  },
];

module.exports = { GACHA_BANNERS };
```

`server/src/utils/gachaBannerSeeder.js`:

```js
const ShopItem = require('../models/ShopItem');
const GachaBanner = require('../models/GachaBanner');
const { GACHA_BANNERS } = require('../data/gachaBanners');
const { RARITY_TIER } = require('./gachaConfig');

// Identity (name, category, value) is only ever written on insert, because `value` is copied onto
// members' equipped flair and must never change. Everything else may be refreshed on a re-seed.
function upsertGachaItem(bannerKey, definition) {
  const sourceKey = `gacha:${bannerKey}:${definition.key}`;
  return ShopItem.findOneAndUpdate(
    { sourceKey },
    {
      $set: {
        description: definition.description,
        tier: RARITY_TIER[definition.rarity],
        isActive: true,
      },
      $setOnInsert: {
        sourceKey,
        name: definition.name,
        category: definition.category,
        value: definition.value,
        cost: 0,
        acquisition: 'gacha',
      },
    },
    { upsert: true, new: true }
  );
}

async function seedBanner(banner) {
  const entries = [];
  for (const definition of banner.items) {
    const item = await upsertGachaItem(banner.key, definition);
    entries.push({ item: item._id, rarity: definition.rarity });
  }

  return GachaBanner.findOneAndUpdate(
    { key: banner.key },
    {
      $set: {
        name: banner.name,
        startsAt: new Date(banner.startsAt),
        endsAt: new Date(banner.endsAt),
        items: entries,
      },
      $setOnInsert: { key: banner.key },
    },
    { upsert: true, new: true }
  );
}

// Idempotent. Returns how many banners were processed.
async function seedGachaBanners(banners = GACHA_BANNERS) {
  for (const banner of banners) {
    await seedBanner(banner);
  }
  return banners.length;
}

module.exports = { seedGachaBanners };
```

`server/scripts/seedGachaBanners.js`:

```js
const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { seedGachaBanners } = require('../src/utils/gachaBannerSeeder');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const count = await seedGachaBanners();
  console.log(`Done: seeded ${count} banner(s)`);

  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
```

Edit `server/package.json`, add after the `seed:shop` script:

```json
    "seed:gacha": "node scripts/seedGachaBanners.js",
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest src/data/gachaBanners.test.js src/utils/gachaBannerSeeder.test.js`
Expected: PASS.

- [ ] **Step 5: Run the whole server suite**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest`
Expected: PASS apart from the one pre-existing failure noted in project memory (`src/models/DecisionQuiz.test.js`, `roundNumber` validation). Anything else failing is a regression from this work.

- [ ] **Step 6: Commit**

```bash
git add server/src/data/gachaBanners.js server/src/data/gachaBanners.test.js server/src/utils/gachaBannerSeeder.js server/src/utils/gachaBannerSeeder.test.js server/scripts/seedGachaBanners.js server/package.json
git commit -m "feat: add launch banner data and gacha banner seeder"
```

---

## Task 9: Client API types and service

**Files:**
- Modify: `client/src/services/api.ts:825` (the `acquisition` union) and add after `shopApi` (line ~932)
- Test: `client/src/services/__tests__/api.test.ts` (add a `describe`; follow the file's existing mocking of `fetch`)

- [ ] **Step 1: Write the failing test**

In `client/src/services/__tests__/api.test.ts` change line 1 to `import { tournamentsApi, gachaApi, setUnauthorizedHandler } from '../api';` and add this block at the end of the file (it stubs `global.fetch` the same way the existing tests do):

```ts
describe('gachaApi', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  function stubFetch() {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: {} }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  }

  const urlOf = (fetchMock: jest.Mock) => fetchMock.mock.calls[0][0] as string;
  const initOf = (fetchMock: jest.Mock) => fetchMock.mock.calls[0][1] as RequestInit;

  test('getBanner reads the public banner endpoint', async () => {
    const fetchMock = stubFetch();

    await gachaApi.getBanner();

    expect(urlOf(fetchMock)).toMatch(/\/gacha\/banner$/);
  });

  test('pullFree posts to the free pull endpoint', async () => {
    const fetchMock = stubFetch();

    await gachaApi.pullFree();

    expect(urlOf(fetchMock)).toMatch(/\/gacha\/pull\/free$/);
    expect(initOf(fetchMock).method).toBe('POST');
  });

  test('pullPaid posts to the paid pull endpoint', async () => {
    const fetchMock = stubFetch();

    await gachaApi.pullPaid();

    expect(urlOf(fetchMock)).toMatch(/\/gacha\/pull\/paid$/);
    expect(initOf(fetchMock).method).toBe('POST');
  });

  test('redeem posts the item id', async () => {
    const fetchMock = stubFetch();

    await gachaApi.redeem('item123');

    expect(urlOf(fetchMock)).toMatch(/\/gacha\/redeem$/);
    expect(JSON.parse(initOf(fetchMock).body as string)).toEqual({ itemId: 'item123' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="services/__tests__/api"`
Expected: FAIL: `gachaApi` is not exported.

- [ ] **Step 3: Write the implementation**

In `client/src/services/api.ts` change line 825 to:

```ts
  acquisition?: 'shop' | 'earned' | 'gacha';
```

and add after the `shopApi` object:

```ts
export type GachaRarity = 'common' | 'rare' | 'epic';

export interface GachaItem {
  _id: string;
  name: string;
  description: string;
  category: FlairCategory;
  value: string;
  tier: ShopItem['tier'];
}

export interface GachaBannerEntry {
  item: GachaItem;
  rarity: GachaRarity;
}

export interface GachaBanner {
  _id: string;
  key: string;
  name: string;
  startsAt: string;
  endsAt: string;
  items: GachaBannerEntry[];
}

export interface GachaMemberState {
  pointsBalance: number;
  tickets: number;
  freePullAvailable: boolean;
  nextFreePullAt: string;
  ownedItemIds: string[];
}

// Everything the banner page displays comes from the server, including every price and odd.
export interface GachaOverview {
  banner: GachaBanner | null;
  nextBanner: { name: string; startsAt: string } | null;
  odds: Record<GachaRarity, number>;
  costs: {
    paidPull: number;
    duplicateTickets: Record<GachaRarity, number>;
    ticketRedeem: Record<GachaRarity, number>;
  };
  member: GachaMemberState | null;
}

export interface GachaPullResult {
  item: GachaItem;
  rarity: GachaRarity;
  duplicate: boolean;
  ticketsGranted: number;
  ticketsSpent: number;
}

export interface GachaPullResponse {
  result: GachaPullResult;
  member: GachaMemberState;
}

export interface GachaClaimCounts {
  daily: { day: string; members: number }[];
  weekly: { weekStart: string; members: number }[];
}

export const gachaApi = {
  getBanner: async () => {
    return apiRequest<ApiResponse<GachaOverview>>('/gacha/banner');
  },

  pullFree: async () => {
    return apiRequest<ApiResponse<GachaPullResponse>>('/gacha/pull/free', { method: 'POST' });
  },

  pullPaid: async () => {
    return apiRequest<ApiResponse<GachaPullResponse>>('/gacha/pull/paid', { method: 'POST' });
  },

  redeem: async (itemId: string) => {
    return apiRequest<ApiResponse<GachaPullResponse>>('/gacha/redeem', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    });
  },

  getClaimCounts: async (days = 14) => {
    return apiRequest<ApiResponse<GachaClaimCounts>>(`/gacha/admin/claims?days=${days}`);
  },
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="services/__tests__/api"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/services/api.ts client/src/services/__tests__/api.test.ts
git commit -m "feat: add gacha API types and client service"
```

---

## Task 10: Client components (odds table, result dialog, banner items)

**Files:**
- Create: `client/src/components/gacha/OddsTable.tsx`, `PullResultDialog.tsx`, `BannerItems.tsx`
- Test: `client/src/components/gacha/__tests__/OddsTable.test.tsx`, `PullResultDialog.test.tsx`, `BannerItems.test.tsx`

Shared rarity styling lives in one tiny module so the three components agree.

- [ ] **Step 1: Write the failing tests**

`client/src/components/gacha/__tests__/OddsTable.test.tsx`:

```tsx
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import OddsTable from '../OddsTable';

const odds = { common: 0.7, rare: 0.25, epic: 0.05 };
const costs = {
  paidPull: 25,
  duplicateTickets: { common: 1, rare: 3, epic: 8 },
  ticketRedeem: { common: 5, rare: 15, epic: 40 },
};

describe('OddsTable', () => {
  test('shows each rarity with its chance as a percentage', () => {
    render(<OddsTable odds={odds} costs={costs} />);

    expect(screen.getByRole('row', { name: /common.*70%/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /rare.*25%/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /epic.*5%/i })).toBeInTheDocument();
  });

  test('shows the tickets a duplicate gives and the tickets a choice costs', () => {
    render(<OddsTable odds={odds} costs={costs} />);

    expect(screen.getByRole('row', { name: /epic.*8.*40/i })).toBeInTheDocument();
  });
});
```

`client/src/components/gacha/__tests__/PullResultDialog.test.tsx`:

```tsx
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import PullResultDialog from '../PullResultDialog';
import { GachaPullResult } from '../../../services/api';

const item = {
  _id: 'i1',
  name: 'Moon Rabbit',
  description: 'Pounding mochi',
  category: 'nameIcon' as const,
  value: '🐇',
  tier: 'mid' as const,
};

const base: GachaPullResult = { item, rarity: 'rare', duplicate: false, ticketsGranted: 0, ticketsSpent: 0 };

describe('PullResultDialog', () => {
  test('shows the item and rarity for a new item', () => {
    render(<PullResultDialog result={base} onClose={jest.fn()} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Moon Rabbit')).toBeInTheDocument();
    expect(screen.getByText(/rare/i)).toBeInTheDocument();
    expect(screen.getByText(/new item/i)).toBeInTheDocument();
  });

  test('says how many tickets a duplicate gave', () => {
    render(<PullResultDialog result={{ ...base, duplicate: true, ticketsGranted: 3 }} onClose={jest.fn()} />);

    expect(screen.getByText(/already owned/i)).toBeInTheDocument();
    expect(screen.getByText(/\+3 tickets/i)).toBeInTheDocument();
  });

  test('says how many tickets a redemption cost', () => {
    render(<PullResultDialog result={{ ...base, ticketsSpent: 15 }} onClose={jest.fn()} />);

    expect(screen.getByText(/15 tickets spent/i)).toBeInTheDocument();
  });

  test('closes from the button', () => {
    const onClose = jest.fn();
    render(<PullResultDialog result={base} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('closes when Escape is pressed', () => {
    const onClose = jest.fn();
    render(<PullResultDialog result={base} onClose={onClose} />);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
```

`client/src/components/gacha/__tests__/BannerItems.test.tsx`:

```tsx
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import BannerItems from '../BannerItems';
import { GachaBannerEntry } from '../../../services/api';

const entries: GachaBannerEntry[] = [
  { rarity: 'common', item: { _id: 'c1', name: 'Red Envelope', description: 'Lucky', category: 'nameIcon', value: '🧧', tier: 'entry' } },
  { rarity: 'epic', item: { _id: 'e1', name: 'Moonlit Castle', description: 'Fortress', category: 'nameIcon', value: '🏯', tier: 'premium' } },
];
const ticketRedeem = { common: 5, rare: 15, epic: 40 };

const baseProps = {
  entries,
  ticketRedeem,
  ownedItemIds: [] as string[],
  tickets: 50,
  canRedeem: true,
  onRedeem: jest.fn(),
};

describe('BannerItems', () => {
  beforeEach(() => baseProps.onRedeem.mockClear());

  test('groups items under their rarity', () => {
    render(<BannerItems {...baseProps} />);

    expect(screen.getByRole('heading', { name: /epic/i })).toBeInTheDocument();
    expect(screen.getByText('Moonlit Castle')).toBeInTheDocument();
    expect(screen.getByText('Red Envelope')).toBeInTheDocument();
  });

  test('lets a member with enough tickets redeem an item they do not own', () => {
    render(<BannerItems {...baseProps} />);

    fireEvent.click(screen.getByRole('button', { name: /redeem moonlit castle for 40 tickets/i }));

    expect(baseProps.onRedeem).toHaveBeenCalledWith(entries[1]);
  });

  test('disables redemption when the member has too few tickets', () => {
    render(<BannerItems {...baseProps} tickets={10} />);

    expect(screen.getByRole('button', { name: /redeem moonlit castle/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /redeem red envelope/i })).toBeEnabled();
  });

  test('marks owned items and does not offer to redeem them', () => {
    render(<BannerItems {...baseProps} ownedItemIds={['e1']} />);

    expect(screen.getByText(/owned/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /redeem moonlit castle/i })).not.toBeInTheDocument();
  });

  test('hides redemption entirely when the viewer cannot redeem', () => {
    render(<BannerItems {...baseProps} canRedeem={false} />);

    expect(screen.queryByRole('button', { name: /redeem/i })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="components/gacha"`
Expected: FAIL: modules not found.

- [ ] **Step 3: Write the implementation**

`client/src/components/gacha/rarity.ts`:

```ts
import { GachaRarity } from '../../services/api';

// Display order, rarest last. The server owns the odds and prices; this only fixes how they are listed.
export const RARITY_ORDER: GachaRarity[] = ['common', 'rare', 'epic'];

export const RARITY_LABELS: Record<GachaRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
};

export const RARITY_BADGE_CLASSES: Record<GachaRarity, string> = {
  common: 'bg-gray-100 text-gray-700',
  rare: 'bg-blue-100 text-blue-800',
  epic: 'bg-purple-100 text-purple-800',
};
```

`client/src/components/gacha/OddsTable.tsx`:

```tsx
import React from 'react';
import { GachaOverview } from '../../services/api';
import { RARITY_ORDER, RARITY_LABELS } from './rarity';

interface OddsTableProps {
  odds: GachaOverview['odds'];
  costs: GachaOverview['costs'];
}

// Odds are published before any pull and are the same numbers the server rolls with.
const formatPercent = (chance: number) => `${Math.round(chance * 1000) / 10}%`;

const OddsTable: React.FC<OddsTableProps> = ({ odds, costs }) => (
  <table className="w-full text-sm" aria-label="Pull odds">
    <thead>
      <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
        <th scope="col" className="py-1">Rarity</th>
        <th scope="col" className="py-1">Chance</th>
        <th scope="col" className="py-1">Tickets from a duplicate</th>
        <th scope="col" className="py-1">Tickets to choose</th>
      </tr>
    </thead>
    <tbody>
      {RARITY_ORDER.map(rarity => (
        <tr key={rarity} className="border-t border-gray-100">
          <td className="py-1.5 font-medium text-gray-900">{RARITY_LABELS[rarity]}</td>
          <td className="py-1.5">{formatPercent(odds[rarity])}</td>
          <td className="py-1.5">{costs.duplicateTickets[rarity]}</td>
          <td className="py-1.5">{costs.ticketRedeem[rarity]}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export default OddsTable;
```

`client/src/components/gacha/PullResultDialog.tsx`:

```tsx
import React, { useEffect } from 'react';
import { GachaPullResult } from '../../services/api';
import FlairItemPreview from '../shop/FlairItemPreview';
import { RARITY_LABELS, RARITY_BADGE_CLASSES } from './rarity';

interface PullResultDialogProps {
  result: GachaPullResult;
  onClose: () => void;
}

const PullResultDialog: React.FC<PullResultDialogProps> = ({ result, onClose }) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const { item, rarity, duplicate, ticketsGranted, ticketsSpent } = result;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div role="dialog" aria-modal="true" aria-label="Pull result" className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${RARITY_BADGE_CLASSES[rarity]}`}>
          {RARITY_LABELS[rarity]}
        </span>
        <div className="my-4">
          <FlairItemPreview item={{ ...item, cost: 0, sortOrder: 0, isActive: true }} />
          <p className="mt-2 text-xs text-gray-500">{item.description}</p>
        </div>
        {duplicate ? (
          <p className="text-sm text-gray-800">
            Already owned. <span className="font-semibold">+{ticketsGranted} tickets</span>
          </p>
        ) : ticketsSpent > 0 ? (
          <p className="text-sm text-gray-800">{ticketsSpent} tickets spent. It's yours!</p>
        ) : (
          <p className="text-sm font-semibold text-green-700">New item!</p>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-md bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default PullResultDialog;
```

`client/src/components/gacha/BannerItems.tsx`:

```tsx
import React from 'react';
import { GachaBannerEntry, GachaOverview } from '../../services/api';
import FlairItemPreview from '../shop/FlairItemPreview';
import { RARITY_ORDER, RARITY_LABELS, RARITY_BADGE_CLASSES } from './rarity';

interface BannerItemsProps {
  entries: GachaBannerEntry[];
  ticketRedeem: GachaOverview['costs']['ticketRedeem'];
  ownedItemIds: string[];
  tickets: number;
  canRedeem: boolean;
  onRedeem: (entry: GachaBannerEntry) => void;
}

const BannerItems: React.FC<BannerItemsProps> = ({
  entries,
  ticketRedeem,
  ownedItemIds,
  tickets,
  canRedeem,
  onRedeem,
}) => (
  <div className="space-y-6">
    {[...RARITY_ORDER].reverse().map(rarity => {
      const inRarity = entries.filter(entry => entry.rarity === rarity);
      if (inRarity.length === 0) {
        return null;
      }
      const cost = ticketRedeem[rarity];

      return (
        <section key={rarity}>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
            <span className={`rounded px-2 py-0.5 text-xs ${RARITY_BADGE_CLASSES[rarity]}`}>
              {RARITY_LABELS[rarity]}
            </span>
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {inRarity.map(entry => {
              const owned = ownedItemIds.includes(entry.item._id);
              return (
                <div key={entry.item._id} className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
                  <FlairItemPreview item={{ ...entry.item, cost: 0, sortOrder: 0, isActive: true }} />
                  <p className="mt-1 text-xs text-gray-500">{entry.item.description}</p>
                  <div className="mt-3">
                    {owned && <span className="text-xs font-medium text-green-700">Owned ✓</span>}
                    {!owned && canRedeem && (
                      <button
                        type="button"
                        onClick={() => onRedeem(entry)}
                        disabled={tickets < cost}
                        aria-label={`Redeem ${entry.item.name} for ${cost} tickets`}
                        className="rounded-md border border-primary-300 px-3 py-1.5 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Redeem · {cost} tickets
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    })}
  </div>
);

export default BannerItems;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="components/gacha"`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add client/src/components/gacha
git commit -m "feat: add gacha odds table, result dialog and banner items components"
```

---

## Task 11: The banner page

**Files:**
- Create: `client/src/pages/Gacha.tsx`
- Test: `client/src/pages/__tests__/Gacha.test.tsx`

The page is public: it fetches the banner whether or not the viewer is signed in, and only shows the action buttons to signed-in members. It does not call `useRequireAuth` (that would redirect signed-out visitors, which AC-26 forbids).

- [ ] **Step 1: Write the failing test**

`client/src/pages/__tests__/Gacha.test.tsx`:

```tsx
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Gacha from '../Gacha';
import { GachaOverview } from '../../services/api';

jest.mock('react-router-dom', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../hooks/useApi', () => ({
  useApi: jest.fn(),
}));

jest.mock('../../services/api', () => ({
  gachaApi: {
    getBanner: jest.fn(),
    pullFree: jest.fn(),
    pullPaid: jest.fn(),
    redeem: jest.fn(),
  },
}));

const { useAuth } = require('../../contexts/AuthContext');
const { useApi } = require('../../hooks/useApi');
const { gachaApi } = require('../../services/api');

const item = (id: string, name: string, value: string) => ({
  _id: id,
  name,
  description: `${name} description`,
  category: 'nameIcon' as const,
  value,
  tier: 'entry' as const,
});

const member = {
  pointsBalance: 60,
  tickets: 7,
  freePullAvailable: true,
  nextFreePullAt: '2027-01-06T05:00:00.000Z',
  ownedItemIds: [] as string[],
};

const overview = (overrides: Partial<GachaOverview> = {}): GachaOverview => ({
  banner: {
    _id: 'b1',
    key: 'winter',
    name: 'Winter Lanterns',
    startsAt: '2027-01-04T05:00:00.000Z',
    endsAt: '2027-01-18T05:00:00.000Z',
    items: [
      { rarity: 'common', item: item('c1', 'Red Envelope', '🧧') },
      { rarity: 'epic', item: item('e1', 'Moonlit Castle', '🏯') },
    ],
  },
  nextBanner: null,
  odds: { common: 0.7, rare: 0.25, epic: 0.05 },
  costs: {
    paidPull: 25,
    duplicateTickets: { common: 1, rare: 3, epic: 8 },
    ticketRedeem: { common: 5, rare: 15, epic: 40 },
  },
  member,
  ...overrides,
});

function mockOverview(data: GachaOverview, refetch = jest.fn()) {
  useApi.mockReturnValue({ data: { data }, loading: false, error: null, refetch });
  return refetch;
}

const pullResponse = {
  data: {
    result: { item: item('c1', 'Red Envelope', '🧧'), rarity: 'common', duplicate: false, ticketsGranted: 0, ticketsSpent: 0 },
    member: { ...member, freePullAvailable: false },
  },
};

describe('Gacha page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ isAuthenticated: true });
  });

  test('shows a loading state', () => {
    useApi.mockReturnValue({ data: null, loading: true, error: null, refetch: jest.fn() });

    render(<Gacha />);

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  test('shows an error with a retry when the banner cannot be loaded', () => {
    const refetch = jest.fn();
    useApi.mockReturnValue({ data: null, loading: false, error: 'boom', refetch });

    render(<Gacha />);
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  test('shows the banner name, dates, items grouped by rarity, and the odds', () => {
    mockOverview(overview());

    render(<Gacha />);

    expect(screen.getByRole('heading', { name: 'Winter Lanterns' })).toBeInTheDocument();
    expect(screen.getByText('Red Envelope')).toBeInTheDocument();
    expect(screen.getByText('Moonlit Castle')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /pull odds/i })).toBeInTheDocument();
  });

  test('shows points, tickets and that the free pull is available', () => {
    mockOverview(overview());

    render(<Gacha />);

    expect(screen.getByText(/60 points/i)).toBeInTheDocument();
    expect(screen.getByText(/7 tickets/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /claim free pull/i })).toBeEnabled();
  });

  test('disables the free pull and says when it renews once claimed', () => {
    mockOverview(overview({ member: { ...member, freePullAvailable: false } }));

    render(<Gacha />);

    expect(screen.getByRole('button', { name: /claim free pull/i })).toBeDisabled();
    expect(screen.getByText(/renews/i)).toBeInTheDocument();
  });

  test('shows the paid pull cost and the balance after it', () => {
    mockOverview(overview());

    render(<Gacha />);

    const button = screen.getByRole('button', { name: /pull for 25 points/i });
    expect(button).toBeEnabled();
    expect(screen.getByText(/35 points after/i)).toBeInTheDocument();
  });

  test('disables the paid pull and says how many more points are needed', () => {
    mockOverview(overview({ member: { ...member, pointsBalance: 20 } }));

    render(<Gacha />);

    expect(screen.getByRole('button', { name: /pull for 25 points/i })).toBeDisabled();
    expect(screen.getByText(/5 more points/i)).toBeInTheDocument();
  });

  test('claiming a free pull shows the result and refreshes the page data', async () => {
    const refetch = mockOverview(overview());
    gachaApi.pullFree.mockResolvedValue(pullResponse);

    render(<Gacha />);
    fireEvent.click(screen.getByRole('button', { name: /claim free pull/i }));

    expect(await screen.findByRole('dialog', { name: /pull result/i })).toBeInTheDocument();
    expect(gachaApi.pullFree).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalled();
  });

  test('a paid pull calls the paid endpoint', async () => {
    mockOverview(overview());
    gachaApi.pullPaid.mockResolvedValue(pullResponse);

    render(<Gacha />);
    fireEvent.click(screen.getByRole('button', { name: /pull for 25 points/i }));

    await waitFor(() => expect(gachaApi.pullPaid).toHaveBeenCalledTimes(1));
  });

  test('redeeming an item spends tickets for that item', async () => {
    mockOverview(overview({ member: { ...member, tickets: 50 } }));
    gachaApi.redeem.mockResolvedValue(pullResponse);

    render(<Gacha />);
    fireEvent.click(screen.getByRole('button', { name: /redeem moonlit castle for 40 tickets/i }));

    await waitFor(() => expect(gachaApi.redeem).toHaveBeenCalledWith('e1'));
  });

  test('shows the server message when a pull fails and leaves no dialog', async () => {
    mockOverview(overview());
    gachaApi.pullFree.mockRejectedValue(new Error("You've already claimed today's free pull"));

    render(<Gacha />);
    fireEvent.click(screen.getByRole('button', { name: /claim free pull/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already claimed/i);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('signed-out visitors see items and odds with a sign-in prompt and no action buttons', () => {
    useAuth.mockReturnValue({ isAuthenticated: false });
    mockOverview(overview({ member: null }));

    render(<Gacha />);

    expect(screen.getByText('Moonlit Castle')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /pull odds/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: /free pull/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pull for/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /redeem/i })).not.toBeInTheDocument();
  });

  test('says there is no banner and when the next one starts', () => {
    mockOverview(overview({
      banner: null,
      member: { ...member, freePullAvailable: false },
      nextBanner: { name: 'Spring Blossoms', startsAt: '2027-03-01T05:00:00.000Z' },
    }));

    render(<Gacha />);

    expect(screen.getByText(/no banner is running/i)).toBeInTheDocument();
    expect(screen.getByText(/spring blossoms/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pull/i })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="pages/__tests__/Gacha"`
Expected: FAIL: `Cannot find module '../Gacha'`.

- [ ] **Step 3: Write the implementation**

`client/src/pages/Gacha.tsx`:

```tsx
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { GiftIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { useApi } from '../hooks/useApi';
import {
  gachaApi,
  GachaOverview,
  GachaPullResponse,
  GachaPullResult,
  GachaBannerEntry,
  ApiResponse,
} from '../services/api';
import { getErrorMessage } from '../utils/apiError';
import OddsTable from '../components/gacha/OddsTable';
import BannerItems from '../components/gacha/BannerItems';
import PullResultDialog from '../components/gacha/PullResultDialog';

const PULL_FAILED_MESSAGE = 'That did not work. Please try again.';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

const daysLeft = (iso: string) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));

const Gacha: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const { data: overviewRes, loading, error, refetch } = useApi<ApiResponse<GachaOverview>>(
    gachaApi.getBanner,
    [isAuthenticated]
  );

  const [result, setResult] = useState<GachaPullResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPulling, setIsPulling] = useState(false);

  const overview = overviewRes?.data;

  const runAction = async (action: () => Promise<ApiResponse<GachaPullResponse>>) => {
    if (isPulling) {
      return;
    }
    setActionError(null);
    setIsPulling(true);
    try {
      const response = await action();
      setResult(response.data.result);
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err, PULL_FAILED_MESSAGE));
    } finally {
      setIsPulling(false);
    }
  };

  const handleRedeem = (entry: GachaBannerEntry) => runAction(() => gachaApi.redeem(entry.item._id));

  if (loading) {
    return <div className="flex items-center justify-center py-12 text-gray-500">Loading banner…</div>;
  }

  if (error || !overview) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <p role="alert" className="mb-4 text-sm text-red-800">We could not load the banner.</p>
        <button
          type="button"
          onClick={refetch}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Try again
        </button>
      </div>
    );
  }

  const { banner, nextBanner, odds, costs, member } = overview;
  const canAct = isAuthenticated && member !== null;
  const shortfall = member ? costs.paidPull - member.pointsBalance : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-center gap-2">
        <GiftIcon className="h-7 w-7 text-primary-600" />
        <h1 className="text-2xl font-bold text-gray-900">Limited Flair Gacha</h1>
      </div>

      {actionError && (
        <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {actionError}
        </div>
      )}

      {!banner ? (
        <div className="rounded-lg border border-gray-200 bg-white p-6 text-center text-gray-600">
          <p>No banner is running right now.</p>
          {nextBanner && (
            <p className="mt-1 text-sm">
              Next up: <span className="font-medium">{nextBanner.name}</span>, starting {formatDate(nextBanner.startsAt)}.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900">{banner.name}</h2>
            <p className="text-sm text-gray-500">
              {formatDate(banner.startsAt)} to {formatDate(banner.endsAt)} · {daysLeft(banner.endsAt)} days left
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Items from this banner leave when it ends, but you keep every item you win.
            </p>
          </div>

          {canAct && member ? (
            <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <p className="mb-3 text-sm text-gray-700">
                You have <span className="font-semibold">{member.pointsBalance} points</span> and{' '}
                <span className="font-semibold">{member.tickets} tickets</span>.
              </p>
              <div className="flex flex-wrap items-start gap-4">
                <div>
                  <button
                    type="button"
                    onClick={() => runAction(gachaApi.pullFree)}
                    disabled={!member.freePullAvailable || isPulling}
                    className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                  >
                    Claim free pull
                  </button>
                  {!member.freePullAvailable && (
                    <p className="mt-1 text-xs text-gray-500">
                      Renews {formatDateTime(member.nextFreePullAt)}
                    </p>
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => runAction(gachaApi.pullPaid)}
                    disabled={shortfall > 0 || isPulling}
                    className="rounded-md border border-primary-300 px-4 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Pull for {costs.paidPull} points
                  </button>
                  <p className="mt-1 text-xs text-gray-500">
                    {shortfall > 0
                      ? `You need ${shortfall} more points`
                      : `${member.pointsBalance - costs.paidPull} points after`}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-sm">
              <Link to="/login" className="font-medium text-primary-600 hover:underline">Sign in</Link>
              {' '}or register to claim a free pull every day.
            </div>
          )}

          <section className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold text-gray-800">Odds</h2>
            <OddsTable odds={odds} costs={costs} />
            <p className="mt-2 text-xs text-gray-500">
              Duplicates give tickets. Spend tickets to choose any item from the banner you want.
            </p>
          </section>

          <BannerItems
            entries={banner.items}
            ticketRedeem={costs.ticketRedeem}
            ownedItemIds={member?.ownedItemIds ?? []}
            tickets={member?.tickets ?? 0}
            canRedeem={canAct}
            onRedeem={handleRedeem}
          />
        </>
      )}

      {result && <PullResultDialog result={result} onClose={() => setResult(null)} />}
    </div>
  );
};

export default Gacha;
```

`ApiResponse` is already exported from `client/src/services/api.ts` (used throughout it); add it to this file's import only if the compiler cannot find it, and if it is not exported, export it there.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="pages/__tests__/Gacha"`
Expected: PASS, 13 tests.

- [ ] **Step 5: Type-check**

Run: `cd client && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add client/src/pages/Gacha.tsx client/src/pages/__tests__/Gacha.test.tsx
git commit -m "feat: add the limited flair gacha banner page"
```

---

## Task 12: Wire it in: route, nav, points label, and owned gacha items in the shop

Won items must be equippable from the shop page (AC-14, AC-22). Today `Shop.tsx:179` treats every owned item that is not "earned" and not in the catalog as "retired", so gacha items would show under the wrong heading.

**Files:**
- Modify: `client/src/App.tsx:55`, `client/src/components/Layout.tsx:38-45`, `client/src/pages/Points.tsx:29`, `client/src/pages/Shop.tsx:178-179,279-312`
- Test: `client/src/pages/__tests__/Shop.test.tsx` (add), `client/src/pages/__tests__/Points.test.tsx` (add)

- [ ] **Step 1: Write the failing tests**

Add to `client/src/pages/__tests__/Shop.test.tsx`, near the existing earned-items test (around line 753), reusing that test's inventory setup:

```tsx
  test('lists owned gacha items under their own heading, not as retired', () => {
    const gachaItem = {
      _id: 'gacha1',
      name: 'Moon Rabbit',
      description: 'Pounding mochi under the full moon',
      category: 'nameColor' as const,
      cost: 0,
      value: 'flair-color-moon',
      tier: 'mid' as const,
      sortOrder: 0,
      isActive: true,
      acquisition: 'gacha' as const,
    } as ShopItem;

    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: gachaItem, purchasedAt: '2027-01-05T00:00:00.000Z' }],
    });

    render(<Shop />);

    expect(screen.getByRole('heading', { name: /gacha/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /owned \(retired\)/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /equip/i })).toBeInTheDocument();
  });
```

Add to `client/src/pages/__tests__/Points.test.tsx`, as a new test inside the existing `describe` that uses `renderLoaded` (the file's helper that feeds a history to the page):

```tsx
  test('labels a gacha pull in the history', () => {
    renderLoaded({
      items: [
        { _id: 'tx3', type: 'gacha_pull', amount: -25, metadata: {}, context: null, createdAt: '2026-01-03T00:00:00Z' },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });

    expect(screen.getByText('Gacha Pull')).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="pages/__tests__/(Shop|Points)"`
Expected: FAIL: the gacha item renders under "Owned (retired)" and the label shows the raw type.

- [ ] **Step 3: Write the implementation**

`client/src/pages/Shop.tsx` replace lines 178-179:

```tsx
  const earnedItems = ownedInTab.filter(i => i.acquisition === 'earned');
  const gachaItems = ownedInTab.filter(i => i.acquisition === 'gacha');
  const retiredItems = ownedInTab.filter(
    i => i.acquisition !== 'earned' && i.acquisition !== 'gacha' && !catalogIds.has(i._id)
  );
```

Change the empty-state condition (line ~279) to include `gachaItems.length === 0`, and add this section between the "Earned" section and the "Owned (retired)" section:

```tsx
      {/* Won from gacha banners — equippable by their owners, never buyable */}
      {gachaItems.length > 0 && (
        <section className={currentItems.length > 0 || earnedItems.length > 0 ? 'mt-8' : undefined}>
          <h2 className="text-sm font-semibold text-gray-700 mb-1">Gacha</h2>
          <p className="text-xs text-gray-500 mb-4">
            Won from limited gacha banners. These cannot be bought.{' '}
            <Link to="/gacha" className="text-primary-600 hover:underline">Visit the gacha →</Link>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gachaItems.map(renderCard)}
          </div>
        </section>
      )}
```

and update the "Owned (retired)" section's top-margin condition to `currentItems.length > 0 || earnedItems.length > 0 || gachaItems.length > 0`.

`client/src/pages/Points.tsx`: add after `weekly_streak_bonus` in `POINT_TYPE_LABELS`:

```ts
  gacha_pull: 'Gacha Pull',
```

`client/src/App.tsx`: add `import Gacha from './pages/Gacha';` with the other page imports, and after the `/shop` route (line 55):

```tsx
                <Route path="/gacha" element={<Gacha />} />
```

`client/src/components/Layout.tsx`: add `GiftIcon,` to the `@heroicons/react/24/outline` import list, and in `playLinks` add a public entry before the signed-in spread:

```tsx
  const playLinks = [
    { name: 'Tournaments', href: '/tournaments', icon: TrophyIcon },
    { name: 'Ranked', href: '/ranked', icon: StarIcon },
    { name: 'Gacha', href: '/gacha', icon: GiftIcon },
    ...(isAuthenticated ? [
      { name: 'Games', href: '/games', icon: ChartBarIcon },
      { name: 'Flair Shop', href: '/shop', icon: SparklesIcon },
    ] : []),
  ];
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd client && npm test -- --watchAll=false --testPathPattern="pages/__tests__/(Shop|Points)|components/__tests__/Layout"`
Expected: PASS. If a Layout test counts nav links and now fails by one, update its expected count: the new link is intentional.

- [ ] **Step 5: Commit**

```bash
git add client/src/App.tsx client/src/components/Layout.tsx client/src/pages/Points.tsx client/src/pages/Shop.tsx client/src/pages/__tests__/Shop.test.tsx client/src/pages/__tests__/Points.test.tsx
git commit -m "feat: add the gacha route, nav link, points label and owned-gacha shop section"
```

---

## Task 13: Full verification

- [ ] **Step 1: Full server suite**

Run: `cd server && MONGO_URI=mongodb://localhost:27017/mahjong-test-gacha npx jest`
Expected: PASS except the one known pre-existing `DecisionQuiz.test.js` failure.

- [ ] **Step 2: Full client suite and build**

Run: `cd client && npm test -- --watchAll=false`
Expected: PASS.

Run: `cd client && npm run build`
Expected: "Compiled successfully" with no new warnings.

- [ ] **Step 3: Prettier**

Run: `npx prettier --check server/src/utils/gacha*.js server/src/utils/clubDay.js server/src/models/Gacha*.js server/src/routes/gacha.js server/src/data/gachaBanners.js client/src/pages/Gacha.tsx client/src/components/gacha`
Expected: all matched files pass. Fix with `--write` and re-commit if any do not.

- [ ] **Step 4: Manual check in the real app**

Seed and run (needs MongoDB and the two `.env` files from `.claude/rules/context.md`):

```bash
cd server && npm run seed:shop && npm run seed:gacha && npm run dev
# second terminal
cd client && npm start
```

The launch banner starts 4 Jan 2027. To see it today, temporarily edit `startsAt` in `server/src/data/gachaBanners.js` to yesterday's date, re-run `npm run seed:gacha`, and revert the edit afterwards (do not commit it).

Check, signed out: `/gacha` shows the banner, grouped items, odds table and a sign-in link, and no buttons.
Check, signed in: the free pull works once and then shows "Renews …"; a second browser tab cannot claim again; a paid pull lowers the points balance and appears in `/points` as "Gacha Pull"; winning a duplicate raises the ticket count; redeeming an item shows it as "Owned ✓"; the item appears under "Gacha" in `/shop` and equips; the item does **not** appear in the shop's buy list.
Check, in MongoDB: `db.gachapulls.find({kind:"free"})` has one row per member per day.

- [ ] **Step 5: Final commit if anything changed**

```bash
git status
git add -A && git commit -m "chore: gacha verification fixes"
```

(Skip if the working tree is clean.)

---

## Spec coverage

| AC | Covered by |
|----|-----------|
| AC-1, AC-2, AC-3, AC-4 | Task 7 (`GET /banner` shape), Task 11 (page shows name, dates, items by rarity, odds, balances, free-pull status, no-banner state) |
| AC-5, AC-6, AC-7 | Task 6 (`claimFreePull`, `getMemberState.nextFreePullAt`), Task 1 (`nextClubMidnight`); unclaimed pulls never accumulate because nothing stores them |
| AC-8 | Task 3 (unique partial index), Task 6 (simultaneous-claims test) |
| AC-9, AC-10 | Task 6 (`buyPull`), Task 7 (shortfall message), Task 11 (cost, balance-after, shortfall) |
| AC-11 | Task 6 (reservation deleted on failure; refused pull costs nothing) |
| AC-12 | Task 6 (ledger row), Task 12 (history label); history context shows the item via `metadata.itemId` with no change to `pointsHistoryContext.js` |
| AC-13, AC-14, AC-15 | Task 5 (grant), Task 10 (result dialog), Task 12 (equip from shop) |
| AC-16 | Task 2 and Task 7: the table the client shows is `RARITY_ODDS`, the same object `rollRarity` uses |
| AC-17, AC-18, AC-19, AC-20 | Task 5 and Task 6 (`redeemForItem`), Task 7 (messages), Task 10 (disabled when short, hidden when owned) |
| AC-21, AC-22 | Task 6 (redeem and pulls need an active banner), Task 5 (ownership is permanent `purchasedItems`) |
| AC-23 | Task 4 |
| AC-24, AC-25, AC-27 | Task 6 (`getClaimCounts`; guests cannot be granted), Task 7 (admin route) |
| AC-26 | Task 7 (public `GET /banner`, auth on every write), Task 11 (signed-out view) |

**Not built here (PRD non-goals):** an admin banner screen, multi-pulls, selling or trading, and pet accessories. There is deliberately no client page for the maintainer claim counts: AC-24 is met by the admin endpoint, and a screen for a handful of numbers can follow if the maintainer wants one.

**Open product values still provisional:** pull price, ticket amounts, odds, timezone, banner dates, and launch items are real working values in `gachaConfig.js` and `gachaBanners.js`, but they are the PRD's open questions OQ-1 to OQ-5, so confirm them before launch.
