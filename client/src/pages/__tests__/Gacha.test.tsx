import React from "react";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Gacha from "../Gacha";

jest.mock("react-router-dom", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

jest.mock("../../contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("../../hooks/useRequireAuth", () => ({
  useRequireAuth: jest.fn(),
}));

jest.mock("../../hooks/useApi", () => ({
  useApi: jest.fn(),
}));

jest.mock("../../services/api", () => ({
  gachaApi: { getBanner: jest.fn() },
}));

jest.mock("../../components/shop/FlairItemPreview", () => ({
  __esModule: true,
  default: ({ item }: { item: { name: string } }) => <span>{item.name}</span>,
}));

const { useAuth } = require("../../contexts/AuthContext");
const { useRequireAuth } = require("../../hooks/useRequireAuth");
const { useApi } = require("../../hooks/useApi");

const config = {
  rarities: ["Common", "Rare"],
  odds: { Common: 0.9, Rare: 0.1 },
  paidPullCost: 100,
  duplicateTicketsByRarity: { Common: 1, Rare: 5 },
  ticketRedemptionCostByRarity: { Common: 10, Rare: 50 },
};

const makeItem = (id: string, name: string, rarity: string) => ({
  id,
  name,
  description: `${name} description`,
  category: "title",
  value: name,
  rarity,
  tier: null,
  previewCss: null,
});

const future = (ms: number) => new Date(Date.now() + ms).toISOString();

const bannerPayload = (extra: Record<string, unknown> = {}) => ({
  banner: {
    id: "b1",
    name: "Spring Banner",
    startsAt: "2026-03-01T00:00:00Z",
    endsAt: future(2 * 86400 * 1000),
    timeRemainingMs: 2 * 86400 * 1000,
    // Deliberately out of config order to prove the page orders groups by config.rarities.
    itemsByRarity: [
      { rarity: "Rare", items: [makeItem("i2", "Golden Crown", "Rare")] },
      { rarity: "Common", items: [makeItem("i1", "Plain Hat", "Common")] },
    ],
  },
  config,
  ...extra,
});

const member = {
  isAuthenticated: true,
  isLoading: false,
  user: { _id: "u1", isGuest: false },
};
const guest = {
  isAuthenticated: true,
  isLoading: false,
  user: { _id: "u2", isGuest: true },
};
const signedOut = { isAuthenticated: false, isLoading: false, user: null };

const mockBanner = (state: {
  data?: unknown;
  loading?: boolean;
  error?: string | null;
}) => {
  useApi.mockReturnValue({ data: null, loading: false, error: null, ...state });
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue(signedOut);
});

describe("Gacha banner page", () => {
  it("shows the banner name, items grouped by rarity, and the odds", () => {
    mockBanner({ data: { data: bannerPayload() } });
    render(<Gacha />);

    expect(
      screen.getByRole("heading", { name: "Spring Banner" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("banner-time-remaining")).toHaveTextContent(
      /^\d+d \d+h \d+m$/,
    );

    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(["Common", "Rare"]);
    expect(screen.getByText("Plain Hat")).toBeInTheDocument();
    expect(screen.getByText("Golden Crown")).toBeInTheDocument();

    const odds = screen.getByRole("table");
    expect(
      within(odds).getByRole("row", { name: /Common.*90%/ }),
    ).toBeInTheDocument();
    expect(
      within(odds).getByRole("row", { name: /Rare.*10%/ }),
    ).toBeInTheDocument();
  });

  it("shows the odds before the items", () => {
    mockBanner({ data: { data: bannerPayload() } });
    render(<Gacha />);

    const oddsHeading = screen.getByRole("heading", { name: "Odds" });
    const itemsHeading = screen.getByRole("heading", {
      name: "Items on this banner",
    });
    expect(
      oddsHeading.compareDocumentPosition(itemsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows balances and the free-pull countdown for a signed-in member", () => {
    useAuth.mockReturnValue(member);
    mockBanner({
      data: {
        data: bannerPayload({
          pointsBalance: 250,
          ticketBalance: 3,
          freePullAvailable: false,
          nextFreePullAt: future(3 * 3600 * 1000 + 5000),
        }),
      },
    });
    render(<Gacha />);

    const balances = screen.getByRole("region", { name: "Your balances" });
    expect(within(balances).getByText("250")).toBeInTheDocument();
    expect(within(balances).getByText("3")).toBeInTheDocument();
    expect(within(balances).getByText(/Renews in 3h/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
  });

  it("says the free pull is available when it is", () => {
    useAuth.mockReturnValue(member);
    mockBanner({
      data: {
        data: bannerPayload({
          pointsBalance: 0,
          ticketBalance: 0,
          freePullAvailable: true,
        }),
      },
    });
    render(<Gacha />);

    expect(screen.getByText("Available")).toBeInTheDocument();
  });

  it.each([
    ["signed-out visitor", signedOut],
    ["guest", guest],
  ])(
    "shows a sign-in prompt and no balances or pull controls for a %s",
    (_label, auth) => {
      useAuth.mockReturnValue(auth);
      mockBanner({ data: { data: bannerPayload() } });
      render(<Gacha />);

      expect(
        screen.getByRole("region", { name: "Sign in to pull" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
        "href",
        "/login",
      );
      expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute(
        "href",
        "/register",
      );
      expect(
        screen.queryByRole("region", { name: "Your balances" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );

  it("shows the no-banner message and next start with no controls", () => {
    useAuth.mockReturnValue(member);
    mockBanner({
      data: {
        data: {
          banner: null,
          config,
          nextBannerStartsAt: "2030-06-01T12:00:00Z",
        },
      },
    });
    render(<Gacha />);

    expect(
      screen.getByText("No banner is running right now."),
    ).toBeInTheDocument();
    expect(screen.getByText(/The next banner starts/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the no-banner message without a next start when none is scheduled", () => {
    mockBanner({
      data: { data: { banner: null, config, nextBannerStartsAt: null } },
    });
    render(<Gacha />);

    expect(
      screen.getByText("No banner is running right now."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/The next banner starts/),
    ).not.toBeInTheDocument();
  });

  it("does not require auth, so signed-out visitors are not redirected", () => {
    mockBanner({ data: { data: bannerPayload() } });
    render(<Gacha />);

    expect(useRequireAuth).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Spring Banner" }),
    ).toBeInTheDocument();
  });

  it("renders a loading state while the banner is fetching", () => {
    mockBanner({ loading: true });
    render(<Gacha />);

    expect(screen.getByText("Loading banner…")).toBeInTheDocument();
  });

  it("renders a loading state while auth is resolving", () => {
    useAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      user: null,
    });
    mockBanner({ data: { data: bannerPayload() } });
    render(<Gacha />);

    expect(screen.getByText("Loading banner…")).toBeInTheDocument();
  });

  it("renders the error message when the fetch fails", () => {
    mockBanner({ error: "Network down" });
    render(<Gacha />);

    expect(screen.getByRole("alert")).toHaveTextContent("Network down");
  });
});
