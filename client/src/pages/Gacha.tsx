import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useApi } from "../hooks/useApi";
import {
  gachaApi,
  shopApi,
  ApiResponse,
  GachaBanner,
  GachaBannerPayload,
  GachaConfig,
  GachaItem,
  GachaPullResult,
  GachaRedemptionResult,
  ShopInventory,
} from "../services/api";
import { GiftIcon } from "@heroicons/react/24/outline";
import FlairItemPreview from "../components/shop/FlairItemPreview";
import PullConfirmDialog from "../components/gacha/PullConfirmDialog";
import PullResult, { PullOutcome } from "../components/gacha/PullResult";
import TicketRedeemList from "../components/gacha/TicketRedeemList";
import { toPreviewItem } from "../components/gacha/toPreviewItem";
import { getErrorMessage } from "../utils/apiError";

const PULL_FAILED_MESSAGE = "That didn't go through. Please try again.";

const ONE_SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;

const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const formatCountdown = (targetIso: string, nowMs: number): string => {
  const totalSeconds = Math.max(
    0,
    Math.floor((new Date(targetIso).getTime() - nowMs) / ONE_SECOND_MS),
  );
  const days = Math.floor(totalSeconds / SECONDS_PER_DAY);
  const hours = Math.floor((totalSeconds % SECONDS_PER_DAY) / SECONDS_PER_HOUR);
  const minutes = Math.floor(
    (totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE,
  );
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  return `${hours}h ${minutes}m ${seconds}s`;
};

const formatOdds = (odds: number): string => {
  const percent = odds * 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
};

const sortGroupsByConfig = (banner: GachaBanner, config: GachaConfig) =>
  [...banner.itemsByRarity].sort(
    (a, b) =>
      config.rarities.indexOf(a.rarity) - config.rarities.indexOf(b.rarity),
  );

const toPullOutcome = (result: GachaPullResult): PullOutcome => ({
  kind: "pull",
  item: result.item,
  rarity: result.rarity,
  isDuplicate: result.isDuplicate,
  ticketsGranted: result.ticketsGranted,
});

const toRedeemOutcome = (result: GachaRedemptionResult): PullOutcome => ({
  kind: "redeem",
  item: result.item,
  rarity: result.rarity,
  ticketsSpent: result.ticketsSpent,
});

// Ticks once a second so countdowns stay live while the page is open.
const useNow = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ONE_SECOND_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
};

const OddsTable: React.FC<{ config: GachaConfig }> = ({ config }) => (
  <section aria-labelledby="gacha-odds-heading" className="mb-6">
    <h2
      id="gacha-odds-heading"
      className="text-lg font-semibold text-gray-900 mb-2"
    >
      Odds
    </h2>
    <table className="min-w-full text-sm bg-white border border-gray-200 rounded-lg">
      <thead>
        <tr className="text-left text-gray-500">
          <th scope="col" className="px-4 py-2 font-medium">
            Rarity
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Chance per pull
          </th>
        </tr>
      </thead>
      <tbody>
        {config.rarities.map((rarity) => (
          <tr key={rarity} className="border-t border-gray-100">
            <th
              scope="row"
              className="px-4 py-2 text-left font-medium text-gray-900"
            >
              {rarity}
            </th>
            <td className="px-4 py-2 text-gray-700">
              {formatOdds(config.odds[rarity] ?? 0)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);

const ItemsByRarity: React.FC<{ banner: GachaBanner; config: GachaConfig }> = ({
  banner,
  config,
}) => {
  const groups = sortGroupsByConfig(banner, config);
  return (
    <section aria-labelledby="gacha-items-heading" className="mb-6">
      <h2
        id="gacha-items-heading"
        className="text-lg font-semibold text-gray-900 mb-2"
      >
        Items on this banner
      </h2>
      {groups.map((group) => (
        <div key={group.rarity} className="mb-4">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            {group.rarity}
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {group.items.map((item) => (
              <li
                key={item.id}
                data-testid={`gacha-item-${item.id}`}
                className="bg-white border border-gray-200 rounded-lg p-3 shadow-sm"
              >
                <FlairItemPreview item={toPreviewItem(item)} />
                <p className="text-xs text-gray-500 mt-2">{item.description}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
};

const SignInPrompt: React.FC = () => (
  <section
    aria-label="Sign in to pull"
    className="mb-6 p-4 bg-primary-50 border border-primary-200 rounded-lg text-sm text-gray-800"
  >
    <p className="mb-2">
      Sign in or register as a club member to pull on this banner.
    </p>
    <div className="flex gap-4">
      <Link
        to="/login"
        className="font-medium text-primary-700 hover:underline"
      >
        Sign in
      </Link>
      <Link
        to="/register"
        className="font-medium text-primary-700 hover:underline"
      >
        Register
      </Link>
    </div>
  </section>
);

interface BalancesProps {
  payload: GachaBannerPayload;
  nowMs: number;
}

const Balances: React.FC<BalancesProps> = ({ payload, nowMs }) => {
  const freePullAvailable = payload.freePullAvailable === true;
  return (
    <section
      aria-label="Your balances"
      className="mb-6 p-4 bg-white border border-gray-200 rounded-lg shadow-sm"
    >
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
        <div>
          <dt className="text-gray-500">Points</dt>
          <dd className="text-lg font-bold text-yellow-600">
            {payload.pointsBalance ?? 0}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">Tickets</dt>
          <dd className="text-lg font-bold text-gray-900">
            {payload.ticketBalance ?? 0}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">Today's free pull</dt>
          <dd className="text-lg font-bold text-gray-900">
            {freePullAvailable && "Available"}
            {!freePullAvailable && payload.nextFreePullAt && (
              <>Renews in {formatCountdown(payload.nextFreePullAt, nowMs)}</>
            )}
            {!freePullAvailable && !payload.nextFreePullAt && "Claimed"}
          </dd>
        </div>
      </dl>
    </section>
  );
};

interface PullControlsProps {
  payload: GachaBannerPayload;
  nowMs: number;
  busy: boolean;
  actionError: string | null;
  onFreePull: () => void;
  onPaidPull: () => void;
}

const PULL_BUTTON_CLASS =
  "px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-md transition-colors";

const PullControls: React.FC<PullControlsProps> = ({
  payload,
  nowMs,
  busy,
  actionError,
  onFreePull,
  onPaidPull,
}) => {
  const freePullAvailable = payload.freePullAvailable === true;
  const pointsBalance = payload.pointsBalance ?? 0;
  const pullCost = payload.config.paidPullCost;
  const pointsShort = pullCost - pointsBalance;
  return (
    <section aria-label="Pulls" className="mb-6">
      {actionError && (
        <div
          role="alert"
          className="mb-3 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800"
        >
          {actionError}
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-6">
        <div>
          <button
            type="button"
            onClick={onFreePull}
            disabled={busy || !freePullAvailable}
            className={PULL_BUTTON_CLASS}
          >
            {freePullAvailable ? "Claim free pull" : "Free pull claimed"}
          </button>
          {!freePullAvailable && payload.nextFreePullAt && (
            <p className="text-xs text-gray-600 mt-1">
              Renews in {formatCountdown(payload.nextFreePullAt, nowMs)}
            </p>
          )}
        </div>
        <div>
          <button
            type="button"
            onClick={onPaidPull}
            disabled={busy || pointsShort > 0}
            className={PULL_BUTTON_CLASS}
          >
            {`Pull for ${pullCost} points`}
          </button>
          {pointsShort > 0 && (
            <p className="text-xs text-gray-600 mt-1">
              {pointsShort} more points needed
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

const NoBanner: React.FC<{ nextBannerStartsAt?: string | null }> = ({
  nextBannerStartsAt,
}) => (
  <div className="text-center py-12 bg-white border border-gray-200 rounded-lg">
    <p className="text-gray-700 font-medium">No banner is running right now.</p>
    {nextBannerStartsAt && (
      <p className="text-sm text-gray-500 mt-1">
        The next banner starts {formatDateTime(nextBannerStartsAt)}.
      </p>
    )}
  </div>
);

const Gacha: React.FC = () => {
  // Deliberately not useRequireAuth: the banner is public. Only member data is conditional on sign-in.
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const nowMs = useNow();

  const isMember = isAuthenticated && !!user && !user.isGuest;

  const [outcome, setOutcome] = useState<PullOutcome | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // A ref, not just state: two clicks in the same tick must still produce one request.
  const inFlight = useRef(false);

  const fetchBanner = React.useCallback(
    (): Promise<ApiResponse<GachaBannerPayload>> => gachaApi.getBanner(),
    // Re-read when sign-in state changes so member balances appear after login.
    [isAuthenticated], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const {
    data: response,
    loading,
    error,
    refetch: refetchBanner,
  } = useApi<ApiResponse<GachaBannerPayload>>(fetchBanner, [isAuthenticated]);

  // Owned items come from the shop inventory; only members have one, so guests never call it.
  const fetchInventory = React.useCallback(
    (): Promise<{ data: ShopInventory } | null> =>
      isMember ? shopApi.getInventory() : Promise.resolve(null),
    [isMember],
  );
  const { data: inventoryRes, refetch: refetchInventory } = useApi<{
    data: ShopInventory;
  } | null>(fetchInventory, [isMember]);

  const runAction = useCallback(
    async (action: () => Promise<PullOutcome>) => {
      if (inFlight.current) {
        return;
      }
      inFlight.current = true;
      setBusy(true);
      setActionError(null);
      setOutcome(null);
      try {
        setOutcome(await action());
        refetchBanner();
        refetchInventory();
      } catch (err) {
        setActionError(getErrorMessage(err, PULL_FAILED_MESSAGE));
      } finally {
        inFlight.current = false;
        setBusy(false);
        setConfirmOpen(false);
      }
    },
    [refetchBanner, refetchInventory],
  );

  const handleFreePull = () =>
    runAction(async () => toPullOutcome((await gachaApi.claimFreePull()).data));
  const handlePaidPull = () =>
    runAction(async () => toPullOutcome((await gachaApi.buyPull()).data));
  const handleRedeem = (item: GachaItem) =>
    runAction(async () =>
      toRedeemOutcome((await gachaApi.redeem(item.id)).data),
    );

  // Keep showing the last good payload while a refresh is in flight so a result is not wiped by a spinner.
  if (authLoading || (loading && !response?.data)) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">Loading banner…</div>
      </div>
    );
  }

  if (!response?.data) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6">
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800"
        >
          {error ?? "Could not load the banner. Please try again later."}
        </div>
      </div>
    );
  }

  const payload = response.data;
  const { banner, config } = payload;
  const ownedItemIds = new Set(
    (inventoryRes?.data?.purchasedItems ?? []).flatMap((p) =>
      p.item ? [p.item._id] : [],
    ),
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <div className="flex items-center gap-2 mb-6">
        <GiftIcon className="h-7 w-7 text-primary-600" />
        <h1 className="text-2xl font-bold text-gray-900">Flair Gacha</h1>
      </div>

      {!banner && <NoBanner nextBannerStartsAt={payload.nextBannerStartsAt} />}

      {banner && (
        <>
          <section aria-label="Current banner" className="mb-6">
            <h2 className="text-xl font-semibold text-gray-900">
              {banner.name}
            </h2>
            <p className="text-sm text-gray-500">
              {formatDate(banner.startsAt)} – {formatDate(banner.endsAt)}
            </p>
            <p className="text-sm font-medium text-gray-700 mt-1">
              Time remaining:{" "}
              <span data-testid="banner-time-remaining">
                {formatCountdown(banner.endsAt, nowMs)}
              </span>
            </p>
          </section>

          {/* Odds come before any pull control so they are visible before the first pull. */}
          <OddsTable config={config} />

          {isMember ? (
            <>
              <Balances payload={payload} nowMs={nowMs} />
              <PullControls
                payload={payload}
                nowMs={nowMs}
                busy={busy}
                actionError={actionError}
                onFreePull={handleFreePull}
                onPaidPull={() => setConfirmOpen(true)}
              />
              {outcome && <PullResult outcome={outcome} />}
              <TicketRedeemList
                items={sortGroupsByConfig(banner, config).flatMap(
                  (group) => group.items,
                )}
                config={config}
                ticketBalance={payload.ticketBalance ?? 0}
                ownedItemIds={ownedItemIds}
                disabled={busy}
                onRedeem={handleRedeem}
              />
            </>
          ) : (
            <SignInPrompt />
          )}

          <ItemsByRarity banner={banner} config={config} />

          {isMember && confirmOpen && (
            <PullConfirmDialog
              cost={config.paidPullCost}
              pointsBalance={payload.pointsBalance ?? 0}
              isPulling={busy}
              onConfirm={handlePaidPull}
              onCancel={() => setConfirmOpen(false)}
            />
          )}
        </>
      )}

      {!banner && !isMember && (
        <div className="mt-6">
          <SignInPrompt />
        </div>
      )}
    </div>
  );
};

export default Gacha;
