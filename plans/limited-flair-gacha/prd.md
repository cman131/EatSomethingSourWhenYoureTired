# PRD: Limited Flair Gacha with Daily Free Pull

**Author:** cman131
**Status:** Draft
**Last Updated:** 2026-12-27
**Product Area:** Mahjong Club Platform
**Parent PRD:** N/A

---

## 1. Problem Statement

### Current State
Members have no reason to visit the site between games. Points come almost entirely from playing and submitting games, with small weekly extras for quizzes and a weekly streak. A visit on a day with no game earns nothing, and visiting daily earns the same as visiting once a week.

The flair shop is a closed catalog. Every item has a fixed price, is bought once and kept forever, and the whole catalog can be finished. Once a member owns what they want, points have no further use, and nothing new appears in the shop to look forward to.

The club cannot currently tell how often members visit. The site records only whether a member visited in a given week.

### Impact
- The site feels like a record-keeping tool, not a place members drop into. Members who play often but only log games in batches have no reason to come back sooner.
- Members who have finished the catalog, or who buy their favorites early, stop engaging with points at all.
- With nothing to compare against, the club cannot tell whether any engagement change actually works.

### Desired Outcome
1. A member has a small, free, daily reason to open the site.
2. Limited-run flair appears and leaves on a schedule, so members come back before an item is gone.
3. Bad luck is never permanent: duplicates turn into tickets that guarantee the item a member wants from the current banner.
4. The club can see, per day, which members visited and claimed.

---

## 2. Goals and Non-Goals

### Goals

1. **Daily reason to visit** — every registered member can claim one free pull per day.
2. **Collectible limited flair** — banners offer gacha-exclusive flair that is available for a limited time and stays with its owners afterward.
3. **Fair luck** — odds are published before any pull, and duplicates convert to tickets that can be redeemed for a chosen item from the current banner.
4. **Points have another use** — members can spend points on additional pulls, so points remain meaningful after the shop catalog is finished.
5. **Visible engagement** — the club can see daily free-pull claims as its measure of daily visits.

### Non-Goals

1. **Virtual pet.** A pet that must be fed and cared for is its own PRD (`plans/mahjong-pet-companions/prd.md`) and ships after this one. A neglected pet gets sad and recovers when fed, becomes ill after longer neglect and needs points-bought medicine, and never leaves or dies. Pet accessories will appear on banners once pets exist (see OQ-8).
2. **Quests and new points-earning methods.** Daily or weekly quests, daily login bonuses, and rewards for commenting or quizzes are out of scope. The free pull grants a pull, not points. This is deferred until the club sees how the gacha affects visits.
3. **Real-money purchases.** Pulls and tickets can never be bought with money.
4. **Sell-back and trading.** Selling flair back for points and trading flair between members are out of scope. Tickets are the only way a duplicate is converted.
5. **Banner admin screen.** Banners are set up by a developer ahead of time. An admin screen is deferred.
6. **Multi-pull bundles.** One pull at a time. Bundled pulls are deferred.
7. **Changes to existing shop items.** Existing flair keeps its current price and stays purchasable as it is today. The gacha only adds new, exclusive items.
8. **Guest accounts.** Guests are excluded, as they are from all points today.

---

## 3. User Stories

### Personas

#### Regular Member (primary)
A registered club member who plays and logs games several times a month and already owns some flair. They would visit more often if there were something small to collect each day.

#### Occasional Member (secondary)
A registered member who plays rarely and logs in mainly to check results. They have few points and own little flair, so the free pull is how they get to collect at all.

#### Club Maintainer (secondary)
The person who sets up banners, adds new flair items, and keeps the economy balanced. They need to schedule banners ahead of time and see whether members are engaging.

### Stories

**S1.** As a regular member, I want to claim a free pull each day so that I have a quick reason to open the site.

**S2.** As a member, I want to see the odds and the current banner's items before I pull so that I know what I might get.

**S3.** As a member, I want to spend points on extra pulls so that I can chase an item I want.

**S4.** As a member, I want a duplicate to give me tickets instead of nothing so that bad luck still moves me toward the item I want.

**S5.** As a member, I want to redeem tickets for any item in the current banner so that I can guarantee the one I want.

**S6.** As a member, I want items I win to stay mine after the banner ends so that I keep what I earned.

**S7.** As an occasional member, I want to see what is on the banner and when it ends so that I can decide whether to join in.

**S8.** As a club maintainer, I want to see how many members claimed a free pull each day so that I can tell whether the gacha is bringing members back.

---

## 4. Proposed Solution

### 4.1 Banner page
A new page shows the current banner: its name, the dates it runs, the exclusive items on it, and how long is left. Items are grouped by rarity. The page shows the odds for each rarity before any pull, the member's points balance, ticket balance, and whether today's free pull is available. When no banner is running, the page says so and shows when the next one starts, if known.

### 4.2 Daily free pull
Each registered member can claim one free pull per day while a banner is running. The pull reveals the result on screen. The free pull renews at midnight in a single club-wide timezone, and the page shows the time left until it renews. A free pull that is not claimed does not carry over.

### 4.3 Paid pulls
A member can spend points to pull as many extra times as they can afford, one pull at a time. Before confirming, the page shows the cost and the points balance after the pull. A pull that fails or cannot be afforded does not cost points.

### 4.4 Results and duplicates
A pull reveals which item the member got and its rarity. If the member already owns the item, they receive tickets instead, and the result screen says how many. A new item is added to the member's flair collection immediately and can be equipped like any other flair.

### 4.5 Tickets
Tickets are a separate balance shown next to points. A member can spend tickets to choose any item from the current banner. Tickets carry over between banners and do not expire. They cannot be earned any other way and cannot be bought, sold, or transferred.

### 4.6 Collection and limited availability
Gacha-exclusive items appear in the member's flair collection and equip the same way as shop flair. They are marked as gacha-exclusive and show the banner they came from. When a banner ends, its items can no longer be pulled or redeemed, but every member who owns one keeps it.

### 4.7 Odds transparency
The odds for each rarity, and any guarantee, are visible on the banner page before a member's first pull and are the same odds the system uses.

### 4.8 Club visibility
A maintainer can see how many distinct members claimed the free pull each day and each week, over time. This is the club's measure of daily visits.

---

## 5. Permissions & Entitlements

- **Who can access this feature?** Registered members who are signed in. Free pulls, paid pulls, and ticket redemption are limited to non-guest accounts.
- **What's the fallback for users without access?** Signed-out visitors and guests can view the banner page, including items and odds, but cannot pull or claim. They see a prompt to sign in or register.
- **Who can see claim counts?** Club maintainers only.

---

## 6. External Dependencies

| Dependency | Purpose |
|------------|---------|
| Flair shop and equip system (existing) | Won items must appear in the member's collection and equip like other flair, including the existing limited-availability behavior that leaves owners with their items. |
| Points balance and history (existing) | Paid pulls spend points and must show in the member's points history. |
| New gacha-exclusive flair art and names | The gacha needs new items; none exist today. Someone must own producing them before launch (see OQ-5). |
| Cancelled shop sink and sell-back plan | Related, not a prerequisite. Tickets partly address the same "what to do with points and duplicates" gap, so that plan stays cancelled unless the club revisits it. |

---

## 7. Acceptance Criteria

### Banner page

**AC-1.** While a banner is running, the banner page shows its name, start and end dates, time remaining, and every exclusive item on it grouped by rarity.

**AC-2.** The banner page shows the odds for each rarity and any guarantee before the member pulls.

**AC-3.** When no banner is running, the page says so and does not offer pulling or ticket redemption.

**AC-4.** The page shows the member's points balance, ticket balance, and whether today's free pull is available.

### Daily free pull

**AC-5.** A signed-in registered member can claim one free pull per day while a banner is running.

**AC-6.** After claiming, the page shows when the free pull renews. It renews at midnight in the club timezone.

**AC-7.** An unclaimed free pull is not carried over to the next day.

**AC-8.** Claiming twice in the same day, including by double-clicking or from two devices, grants only one free pull.

### Paid pulls

**AC-9.** A member can spend points to pull when they have enough points, and the cost is shown before they confirm.

**AC-10.** A member without enough points cannot pull, and sees how many more points they need.

**AC-11.** A pull that fails does not cost points and does not use up a free pull. The member can retry.

**AC-12.** Each paid pull appears in the member's points history, labeled as a gacha pull.

### Results and duplicates

**AC-13.** Every pull shows the item won and its rarity.

**AC-14.** A new item is added to the member's collection immediately and can be equipped like other flair.

**AC-15.** A duplicate item gives the member tickets instead of a second copy, and the result screen says how many tickets were granted. (Contingent on OQ-1; degrades to a placeholder ticket amount if unresolved.)

**AC-16.** The odds used for a pull match the odds shown on the banner page.

### Tickets

**AC-17.** A member can spend tickets to choose any item on the current banner, including an item they do not own yet.

**AC-18.** A member cannot spend more tickets than they have. The ticket cost is shown before they confirm. (Contingent on OQ-1.)

**AC-19.** Unspent tickets carry over into the next banner and never expire.

**AC-20.** Choosing an item the member already owns is not allowed and the member is told why.

### Limited availability

**AC-21.** When a banner ends, its items can no longer be pulled or chosen with tickets.

**AC-22.** Members who own a banner's items keep them after it ends and can still equip them.

**AC-23.** Gacha-exclusive items are not offered in the regular flair shop.

### Visit visibility

**AC-24.** A club maintainer can see the number of distinct members who claimed a free pull on each day and in each week.

**AC-25.** Claim counts exclude guest accounts.

### Permissions & Entitlements

**AC-26.** Signed-out visitors and guests can view the banner page and odds, but cannot pull, claim, or choose with tickets, and see a sign-in prompt.

**AC-27.** Only club maintainers can see claim counts.

---

## 8. Success Metrics

### Leading Indicators (weeks to months post-launch)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Members who claim at least one free pull in a week | TBD — pending baseline data | Distinct members with a free-pull claim in the week, from the claim log |
| Average free-pull claims per active member per week | TBD — pending baseline data | Claims in the week divided by distinct claimers |
| Members who have claimed on three or more days in a week | TBD — pending baseline data | Claim log, grouped by member and week |
| Share of pulls that are paid | TBD — pending baseline data | Paid pulls divided by all pulls |

### Lagging Indicators (quarters post-launch)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Weekly claimers as a share of active members | TBD — pending baseline data | Distinct weekly claimers divided by members with a verified game in the quarter |
| Banners with at least half of active members owning one item | TBD — pending baseline data | Ownership of banner items by member at banner end |
| Points held unspent by members who own the full shop catalog | TBD — pending baseline data | Points balances for members who own every shop item, before and after launch |

There is no daily visit history before launch, so no baseline exists. The claim log starts at launch. With under 30 active members, counts per person are more meaningful than percentages.

---

## 9. Open Questions

### 9.1 Resolved Decisions

| # | Topic | Decision |
|---|-------|----------|
| OQ-A | Primary goal | Visiting the site more often is the target, ahead of game logging or in-person attendance. |
| OQ-B | First slice | The limited flair gacha only. The virtual pet and quests are deferred to later PRDs. |
| OQ-C | Pull currency | Pulls cost existing points. Duplicates of one-use items turn into a separate ticket currency. |
| OQ-D | Ticket use | Tickets redeem for any item in the current banner, which also serves as the pity route. |
| OQ-E | Visit driver | One free pull per day. |
| OQ-F | Item supply | New gacha-exclusive items only; existing shop items are unchanged. |
| OQ-G | Banner control | Developer-seeded schedule. No admin screen in this slice. |
| OQ-H | Ticket expiry | Tickets carry over between banners and never expire. |
| OQ-I | Daily reset | Midnight in one club timezone. |
| OQ-J | Measuring visits | Daily visit tracking was dropped. The free-pull claim log is the visit measure because a free daily pull gives nearly every visiting member a reason to claim. |
| OQ-K | Audience | A small adult club (under 30 active), so odds disclosure is a light, honest page, not a regulated one, and metrics use counts. |
| OQ-L | Guests | Guests are excluded, matching how all points awards work today. |
| OQ-M | Pet neglect | A neglected pet gets sad and recovers when fed, becomes ill after longer neglect and needs points-bought medicine, and never leaves or dies. Defined in the pet PRD. |
| OQ-N | New earning methods | None in this slice. The free pull grants a pull, not points. |

### 9.2 Open Items

| # | Question | Owner | Priority |
|---|----------|-------|----------|
| OQ-1 | What does a paid pull cost in points, how many tickets does a duplicate give, and how many tickets does choosing an item cost? Together these decide whether the economy inflates. | Product | High |
| OQ-2 | What rarity tiers does a banner have, and what are the odds for each? | Product | High |
| OQ-3 | Which timezone is the club timezone? | Product | Low |
| OQ-4 | How long does a banner run, and how often does a new one start? | Product | Medium |
| OQ-5 | Who makes the new gacha-exclusive flair items, and how many items does a banner need before launch? | Product | High |
| OQ-6 | Could a free daily pull plus carried-over tickets plus choose-any-item let members complete every banner too easily? Does the ticket price or a ticket cap need to change? | Engineering | Medium |
| OQ-7 | What should members see when they already own every item on a banner and keep earning tickets? | Product | Medium |
| OQ-8 | Once pets ship, do banners include pet accessories alongside profile flair, and do accessories take banner slots or get their own section? | Product | Medium |

---

## Appendix — Related Documents

- Product Vision: `docs/product-vision.md (not yet written)`
- Dependent PRD: `plans/mahjong-pet-companions/prd.md` (pet accessories appear on banners)
- Existing points amounts: `server/src/utils/pointsConfig.js`
- Prestige and limited-time flair: `docs/completed-tech-debt/flair/prestige-earn-only-shop-items.md`
- Shop sink and sell-back (cancelled): `docs/tech-debt/flair/shop-points-sink-and-sellback.md`
- Earlier earning paths: `docs/completed-tech-debt/points/new-earning-paths-quizzes-and-streaks.md`
