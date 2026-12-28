import React from "react";
import { GachaConfig, GachaItem } from "../../services/api";
import FlairItemPreview from "../shop/FlairItemPreview";
import { toPreviewItem } from "./toPreviewItem";

interface TicketRedeemListProps {
  items: GachaItem[];
  config: GachaConfig;
  ticketBalance: number;
  ownedItemIds: Set<string>;
  disabled: boolean;
  onRedeem: (item: GachaItem) => void;
}

const OWNED_REASON = "You already own this item";

const formatTickets = (count: number): string =>
  `${count} ${count === 1 ? "ticket" : "tickets"}`;

const TicketRedeemList: React.FC<TicketRedeemListProps> = ({
  items,
  config,
  ticketBalance,
  ownedItemIds,
  disabled,
  onRedeem,
}) => (
  <section aria-labelledby="gacha-redeem-heading" className="mb-6">
    <h2
      id="gacha-redeem-heading"
      className="text-lg font-semibold text-gray-900 mb-2"
    >
      Redeem tickets
    </h2>
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.map((item) => {
        const cost = config.ticketRedemptionCostByRarity[item.rarity] ?? 0;
        const owned = ownedItemIds.has(item.id);
        const shortfall = cost - ticketBalance;
        const reason = owned
          ? OWNED_REASON
          : shortfall > 0
            ? `${shortfall} more ${shortfall === 1 ? "ticket" : "tickets"} needed`
            : null;
        return (
          <li
            key={item.id}
            data-testid={`redeem-item-${item.id}`}
            className="bg-white border border-gray-200 rounded-lg p-3 shadow-sm"
          >
            <FlairItemPreview item={toPreviewItem(item)} />
            <p className="text-xs text-gray-500 mt-1">
              <span>{item.rarity}</span> · <span>{formatTickets(cost)}</span>
            </p>
            <button
              type="button"
              onClick={() => onRedeem(item)}
              disabled={disabled || reason !== null}
              aria-label={`Redeem ${item.name}`}
              className="mt-2 px-3 py-1.5 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-md transition-colors"
            >
              Redeem
            </button>
            {reason && <p className="text-xs text-gray-600 mt-1">{reason}</p>}
          </li>
        );
      })}
    </ul>
  </section>
);

export default TicketRedeemList;
