// Single source of truth for limited-flair gacha economy values. The roll/pull/redeem services
// and the public banner route (via getPublicGachaConfig) all read from this file so the odds the
// system rolls with are, by construction, the odds shown on the banner page.
//
// PLACEHOLDER VALUES: rarity tiers and odds (OQ-2), the paid-pull cost, tickets per duplicate,
// and the ticket redemption cost (OQ-1) are still undecided in the PRD. Retuning them is a
// single change to this file. The duplicate-ticket amounts are explicitly allowed to be
// placeholders (AC-15).
//
// There is deliberately no separate pity guarantee: ticket redemption is the guarantee (OQ-D).

// Ordered from most to least common.
const RARITIES = Object.freeze(['common', 'rare', 'epic']);

// Probability of rolling each rarity. Must sum to 1.
const RARITY_ODDS = Object.freeze({ common: 0.7, rare: 0.25, epic: 0.05 });

// Points charged for a paid pull.
const PAID_PULL_COST = 25;

// Tickets granted when a pull lands on an item the user already owns.
const DUPLICATE_TICKETS_BY_RARITY = Object.freeze({ common: 1, rare: 3, epic: 8 });

// Tickets required to choose an item of that rarity from the current banner. Set to 10x the
// duplicate-ticket amount for every rarity, so a free daily pull plus carried-over tickets cannot
// complete a banner too easily (OQ-6; raised from 5/15/40).
const TICKET_REDEMPTION_COST_BY_RARITY = Object.freeze({ common: 10, rare: 30, epic: 80 });

// Display-safe subset for the public banner route. Returns fresh copies so callers cannot
// mutate the shared config.
function getPublicGachaConfig() {
  return {
    rarities: [...RARITIES],
    odds: { ...RARITY_ODDS },
    paidPullCost: PAID_PULL_COST,
    duplicateTicketsByRarity: { ...DUPLICATE_TICKETS_BY_RARITY },
    ticketRedemptionCostByRarity: { ...TICKET_REDEMPTION_COST_BY_RARITY },
  };
}

module.exports = {
  RARITIES,
  RARITY_ODDS,
  PAID_PULL_COST,
  DUPLICATE_TICKETS_BY_RARITY,
  TICKET_REDEMPTION_COST_BY_RARITY,
  getPublicGachaConfig,
};
