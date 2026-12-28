# PRD: Mahjong Pet Companions

**Author:** cman131
**Status:** Draft
**Last Updated:** 2026-12-27
**Product Area:** Mahjong Club Platform
**Parent PRD:** N/A

---

## 1. Problem Statement

### Current State
Members have no ongoing relationship with the site. They visit to log a game or check results, and there is nothing to come back to in between. The only things to spend points on are one-time flair purchases from a finite catalog, so a member who owns what they want has no reason to earn or keep points.

The club also has no shared character or personality on the site. Members often prop a phone next to the board at the table, and the site offers nothing for that moment.

### Impact
- Visits stay tied to game nights, so the site feels like a record-keeping tool, not a place members enjoy.
- Points have no ongoing use after the shop catalog is finished, which weakens the reward loop for the members who play the most.
- The club has no fun, shareable element that makes the site feel like part of the club.

### Desired Outcome
1. A member has a small, daily, low-pressure reason to visit: a companion pet that they can pet, feed, and train.
2. Points have an ongoing, meaningful use through food, medicine, and buying new pets.
3. A member can open a companion page at the table and see their pet next to them.
4. Pets can grow stronger over time, which sets up a later minigame between pets.
5. Neglect is never punishing: a pet never dies or leaves, and caring for it again always brings it back.

---

## 2. Goals and Non-Goals

### Goals

1. **Daily companion care** — each pet can be petted for free at any time and fed with points, giving members a reason to return.
2. **Pet collection** — members choose from a few species, name their pets, and can own several.
3. **Weekly training** — a pet in good condition trains toward a chosen stat, and progress grows on each good day.
4. **Table companion page** — a page that shows the pet beside the member with quick petting and an idle animation.
5. **Points with a purpose** — food, medicine, and buying pets give points ongoing uses.
6. **Accessories from the gacha** — pet accessories are available on gacha banners.

### Non-Goals

1. **Pet minigame.** Fighting, racing, or playing against other members' pets or computer opponents is a separate follow-up PRD. Stats are earned in this release but have no competitive use until then.
2. **Pet death or running away.** A pet is never lost, however long it goes uncared for.
3. **Real-money purchases.** Pets, food, medicine, and accessories can never be bought with money.
4. **Pet trading and gifting.** Members cannot trade or give pets to each other.
5. **Club activity affecting the pet.** Logging games, taking quizzes, and other site activity have no effect on a pet's care or stats.
6. **Free illness recovery.** There is no free route to cure an ill pet; this is a chosen design (see OQ-6).
7. **Table tools.** Dice rolls, timers, and other table utilities on the companion page are not part of this release.
8. **Guest accounts.** Guests are excluded, as they are from all points today.

---

## 3. User Stories

### Personas

#### Regular Member (primary)
A registered member who plays and logs games often and already has some flair. They enjoy small daily rituals and would keep a pet cared for, especially if it can be shown at the table.

#### Occasional Member (secondary)
A registered member who plays rarely and has few points. They may adopt a pet but could struggle to afford food and medicine, and need the pet to forgive missed weeks.

#### Club Maintainer (secondary)
The person who adds species, sets prices, and keeps the points economy balanced. They need to see whether pets are being cared for and how much they drain or add to the economy.

### Stories

**S1.** As a member, I want to buy a pet from a few species and name it so that I have a companion that feels like mine.

**S2.** As a member, I want to pet my pet for free whenever I like so that I can enjoy it without spending anything.

**S3.** As a member, I want to feed my pet with points so that it stays healthy and happy.

**S4.** As a member, I want to see my pet's mood and condition at a glance so that I know what it needs.

**S5.** As a member, I want a sad pet to recover when I feed it so that missing a few days is never a disaster.

**S6.** As a member, I want to buy medicine when my pet is ill so that I can bring it back.

**S7.** As a member, I want to choose a stat to train each week so that my pet grows the way I like.

**S8.** As a member, I want to see my pet's training progress and stats so that I know it is paying off.

**S9.** As a member, I want a companion page I can open at the table so that my pet is next to me during play.

**S10.** As a member, I want to own several pets and choose which one is shown so that I can collect and switch.

**S11.** As a member, I want to put accessories from gacha banners on my pet so that it looks the way I want.

**S12.** As a club maintainer, I want to see how many members have pets and how often they are cared for so that I can tell whether pets are working and balance the economy.

---

## 4. Proposed Solution

### 4.1 Pet shop and adoption
A new section of the shop sells pets for points. Members browse a small set of species, see the price, and buy one. After buying, the member names the pet. A member can buy as many pets as they can afford, including more than one of the same species. Each pet is a separate companion with its own name, mood, and stats.

### 4.2 Petting
A member can pet any of their pets at any time, free and unlimited. Petting gives a reaction but does not feed the pet or improve its condition.

### 4.3 Feeding
Feeding a pet costs points. Feeding brings a hungry pet back to a content state and restarts the time since it was last fed. Before confirming, the page shows the cost and the points balance after feeding. A member with several pets feeds each one separately.

### 4.4 Mood and condition
A pet is in one of these conditions: content, hungry, sad, or ill. A recently fed pet is content. A pet becomes hungry within about a day, sad after about four to five days unfed, and ill after about eight days unfed. The pet's current condition is shown on its page and on the companion page. A pet's condition is always the same wherever it appears.

### 4.5 Recovery and illness
A sad pet becomes content again as soon as it is fed. An ill pet needs medicine, which costs points; feeding alone does not cure illness. There is no free way to cure illness. A pet is never lost, however long it is ill or unfed.

### 4.6 Weekly training
Each week, a member chooses one stat to train for each pet. On every day the pet is in good condition (content or hungry), progress toward a stat gain grows. A sad or ill pet makes no progress that day, but progress already earned is kept. At the end of the week, the pet's stat increases by the amount of progress earned. The member can pick a new focus for the next week.

### 4.7 Stats
Each pet has a small set of stats that grow through training. Stats are shown on the pet's page and the companion page. In this release stats are for growth and display only; they gain a use when the minigame ships.

### 4.8 Companion page
A page the member can open at the table shows one chosen pet with its mood and stats. Tapping the pet pets it, and the pet shows a small idle animation when nothing is happening. The page works well on a phone propped beside the board.

### 4.9 Several pets
A member can own several pets and choose which one the companion page shows. All of a member's pets are listed on their pets page with their current condition.

### 4.10 Accessories from gacha banners
Pet accessories appear as items on gacha banners, alongside profile flair. A member who wins an accessory can equip it on any of their pets and see it on the pet and the companion page. Accessories stay with the member and are not tied to one pet.

### 4.11 Club visibility
A club maintainer can see how many members have pets and how many care actions members took each day and week.

---

## 5. Permissions & Entitlements

- **Who can access this feature?** Registered members who are signed in. Buying pets, feeding, medicine, training, and the companion page are limited to non-guest accounts.
- **What's the fallback for users without access?** Signed-out visitors and guests can browse the pet shop and see species, but cannot buy or care for pets. They see a prompt to sign in or register.
- **Who can see care counts?** Club maintainers only.

---

## 6. External Dependencies

| Dependency | Purpose |
|------------|---------|
| **Prerequisite:** Limited Flair Gacha (`plans/limited-flair-gacha/prd.md`) | Pet accessories are won on gacha banners, so banners, pulls, and item ownership must exist first. |
| Points balance and history (existing) | Buying pets, food, and medicine spend points and must appear in the points history. |
| Flair shop (existing) | The pet shop sits alongside the flair shop and follows the same purchase experience. |
| New pet species art and animations | Each species needs art and an idle animation. Someone must own producing them before launch (see OQ-2). |
| Pet minigame (future PRD) | Stats gain a use when the minigame ships. Not a prerequisite. |

---

## 7. Acceptance Criteria

### Pet shop and adoption

**AC-1.** The pet shop lists each available species with its price.

**AC-2.** A member with enough points can buy a pet, and the cost is shown before they confirm.

**AC-3.** A member without enough points cannot buy a pet and sees how many more points they need.

**AC-4.** After buying, the member names the pet before it appears on their pets page.

**AC-5.** A member can own several pets, including several of the same species. (Contingent on OQ-3.)

**AC-6.** A purchase that fails does not cost points.

### Petting and feeding

**AC-7.** A member can pet any of their pets at any time, as many times as they like, at no cost.

**AC-8.** Petting does not change a pet's hunger or condition.

**AC-9.** A member can feed a pet when they have enough points, and the cost is shown before they confirm.

**AC-10.** A member without enough points cannot feed a pet and sees how many more points they need.

**AC-11.** Feeding a pet restarts the time since it was last fed.

**AC-12.** Feeding and medicine purchases appear in the member's points history.

### Mood, condition, and recovery

**AC-13.** Each pet shows its condition as content, hungry, sad, or ill.

**AC-14.** A pet becomes sad after about four to five days unfed and ill after about eight days unfed. (Contingent on OQ-7 for exact timing.)

**AC-15.** Feeding a sad pet returns it to a content state.

**AC-16.** Feeding an ill pet does not cure it; only medicine cures illness.

**AC-17.** A pet is never lost, deleted, or removed because it went uncared for.

**AC-18.** A pet's condition is the same on its page, the pets list, and the companion page.

### Training and stats

**AC-19.** A member can choose one stat to train for each pet each week.

**AC-20.** On each day a pet is content or hungry, progress toward a stat gain grows.

**AC-21.** On a day a pet is sad or ill, it makes no progress, and progress already earned is kept.

**AC-22.** At the end of the week, the pet's chosen stat increases by the amount of progress earned. (Contingent on OQ-4.)

**AC-23.** The member can see their pet's current stats and this week's training progress.

**AC-24.** If the member picks no focus for a week, no progress is earned that week.

### Companion page

**AC-25.** The companion page shows one chosen pet with its name, condition, and stats.

**AC-26.** Tapping the pet pets it and shows a reaction.

**AC-27.** The pet shows a small idle animation when it is not being petted.

**AC-28.** The companion page is usable on a phone in portrait and landscape.

### Several pets and accessories

**AC-29.** A member can choose which of their pets the companion page shows.

**AC-30.** Pet accessories won on a gacha banner can be equipped on any of the member's pets and show on the pet and the companion page. (Contingent on the gacha PRD shipping first.)

**AC-31.** Accessories stay with the member if a pet is changed.

### Club visibility

**AC-32.** A club maintainer can see the number of members with at least one pet and the number of care actions per day and per week.

**AC-33.** Care counts exclude guest accounts.

### Permissions & Entitlements

**AC-34.** Signed-out visitors and guests can browse species but cannot buy, feed, treat, or train pets, and see a sign-in prompt.

**AC-35.** Only club maintainers can see care counts.

---

## 8. Success Metrics

### Leading Indicators (weeks to months post-launch)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Members who adopt at least one pet | TBD — pending baseline data | Distinct members who bought a pet, from the shop purchase log |
| Members who care for a pet in a week | TBD — pending baseline data | Distinct members with a feed, medicine, or training action in the week |
| Members with a training focus chosen for the current week | TBD — pending baseline data | Pets with a chosen focus divided by pets in good condition |
| Points spent on food and medicine per active member per week | TBD — pending baseline data | Points history, grouped by member and week |

### Lagging Indicators (quarters post-launch)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Share of members who still care for a pet after a quarter | TBD — pending baseline data | Distinct members with a care action in the quarter divided by members who ever adopted |
| Pets that spent more than eight days ill in a quarter | TBD — pending baseline data | Condition history by pet |
| Points held by members who own the full shop catalog, before and after pets | TBD — pending baseline data | Points balances for members who own every shop item |

There is no baseline for pet engagement before launch. With under 30 active members, counts per person are more meaningful than percentages.

---

## 9. Open Questions

### 9.1 Resolved Decisions

| # | Topic | Decision |
|---|-------|----------|
| OQ-A | Slice | Pets ship as a second PRD after the gacha. The gacha is a prerequisite because accessories appear on its banners. |
| OQ-B | Minigame | Deferred to its own follow-up PRD. Stats have no competitive use until then. |
| OQ-C | Care loop | Petting is free and unlimited; feeding costs points. |
| OQ-D | Payoff | A pet in good condition trains toward a chosen stat each week, and a companion page lets the member keep the pet at the table. |
| OQ-E | Link to play | Care is independent of club activity. |
| OQ-F | Species | Members pick from a few species. |
| OQ-G | Training | Pick one focus each week, and progress grows on each day the pet is in good condition. |
| OQ-H | Neglect timing | A pet is sad after four to five days unfed. |
| OQ-I | Illness | A pet is ill after about eight days unfed and needs points-bought medicine, with no free route. A pet is never lost. |
| OQ-J | Companion page | Shows the pet with quick petting and a small idle animation. |
| OQ-K | Accessories | Pet accessories appear on gacha banners. The gacha ships first. |
| OQ-L | Adoption | Members can own several pets, each bought from a pet shop with points. |
| OQ-M | Guests | Guests are excluded, matching how all points work today. |
| OQ-N | Audience | A small adult club (under 30 active), so metrics use counts. |

### 9.2 Open Items

| # | Question | Owner | Priority |
|---|----------|-------|----------|
| OQ-1 | What do a pet, a feeding, and a dose of medicine each cost, and how large a points sink does the club want? Several pets multiply the daily food bill, so prices decide whether pets drain or barely touch the economy. | Product | High |
| OQ-2 | How many species at launch, what are they, and who makes the art and idle animations? | Product | High |
| OQ-3 | Should there be a limit on how many pets one member can own, given that care and cost scale with pets? | Product | Medium |
| OQ-4 | Which stats exist, how much does a week of training raise a stat, and is there a maximum? | Product | High |
| OQ-5 | Is it acceptable that a member with no points and an ill pet is stuck until they earn points? Is there any lighter fix, such as a very cheap medicine price? | Product | Medium |
| OQ-6 | Should the first illness for a new member be cured free? | Product | Low |
| OQ-7 | What are the exact day counts for hungry, sad, and ill, and does feeding a sad pet reset everything at once? | Product | Medium |
| OQ-8 | Can a pet's condition be worked out from when it was last fed, with no background process, and can training progress be fairly worked out the same way? | Engineering | High |
| OQ-9 | If a member owns several pets, can one visit care for all of them quickly, and does the companion page need a way to feed from there? | Product | Medium |
| OQ-10 | Do pet accessories take banner slots from profile flair, or do banners get separate pet sections? | Product | Medium |

---

## Appendix — Related Documents

- Product Vision: `docs/product-vision.md (not yet written)`
- Prerequisite PRD: `plans/limited-flair-gacha/prd.md`
- Existing points amounts: `server/src/utils/pointsConfig.js`
- Flair shop: `docs/completed-tech-debt/flair/points-shop-cosmetic-flair.md`
