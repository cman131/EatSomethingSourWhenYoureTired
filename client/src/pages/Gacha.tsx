import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useApi } from "../hooks/useApi";
import {
  gachaApi,
  ApiResponse,
  GachaBanner,
  GachaBannerPayload,
  GachaConfig,
  GachaItem,
  ShopItem,
} from "../services/api";
import { GiftIcon } from "@heroicons/react/24/outline";
import FlairItemPreview from "../components/shop/FlairItemPreview";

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

// The preview component renders ShopItems; gacha payload items carry `id` instead of `_id` and no cost.
const toPreviewItem = (item: GachaItem): ShopItem => ({
  _id: item.id,
  name: item.name,
  description: item.description,
  category: item.category,
  cost: 0,
  value: item.value,
  tier: item.tier ?? "entry",
  previewCss: item.previewCss,
  sortOrder: 0,
  isActive: true,
  acquisition: "gacha",
  rarity: item.rarity,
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
  const groups = [...banner.itemsByRarity].sort(
    (a, b) =>
      config.rarities.indexOf(a.rarity) - config.rarities.indexOf(b.rarity),
  );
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

  const fetchBanner = React.useCallback(
    (): Promise<ApiResponse<GachaBannerPayload>> => gachaApi.getBanner(),
    // Re-read when sign-in state changes so member balances appear after login.
    [isAuthenticated], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const {
    data: response,
    loading,
    error,
  } = useApi<ApiResponse<GachaBannerPayload>>(fetchBanner, [isAuthenticated]);

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">Loading banner…</div>
      </div>
    );
  }

  if (error || !response?.data) {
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
  const isMember = isAuthenticated && !!user && !user.isGuest;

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
            <Balances payload={payload} nowMs={nowMs} />
          ) : (
            <SignInPrompt />
          )}

          <ItemsByRarity banner={banner} config={config} />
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
