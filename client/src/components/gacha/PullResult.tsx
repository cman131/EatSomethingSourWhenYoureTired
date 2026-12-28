import React from "react";
import { GachaItem, GachaRarity } from "../../services/api";
import FlairItemPreview from "../shop/FlairItemPreview";
import { toPreviewItem } from "./toPreviewItem";

export type PullOutcome =
  | {
      kind: "pull";
      item: GachaItem;
      rarity: GachaRarity;
      isDuplicate: boolean;
      ticketsGranted: number;
    }
  | {
      kind: "redeem";
      item: GachaItem;
      rarity: GachaRarity;
      ticketsSpent: number;
    };

const describeOutcome = (outcome: PullOutcome): string => {
  if (outcome.kind === "redeem") {
    return `Redeemed for ${outcome.ticketsSpent} tickets`;
  }
  if (outcome.isDuplicate) {
    return `Duplicate: +${outcome.ticketsGranted} tickets`;
  }
  return "New item!";
};

const PullResult: React.FC<{ outcome: PullOutcome }> = ({ outcome }) => (
  <section
    aria-label="Pull result"
    className="mb-6 p-4 bg-white border border-primary-200 rounded-lg shadow-sm"
  >
    <div className="flex items-center justify-between mb-2">
      <span className="text-sm font-semibold text-gray-700">
        {outcome.rarity}
      </span>
      <span className="text-sm font-medium text-primary-700">
        {describeOutcome(outcome)}
      </span>
    </div>
    <FlairItemPreview item={toPreviewItem(outcome.item)} />
    <p className="text-xs text-gray-500 mt-2">{outcome.item.description}</p>
  </section>
);

export default PullResult;
