import React from "react";
import {
  act,
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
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

jest.mock("../../services/api", () => ({
  gachaApi: {
    getBanner: jest.fn(),
    claimFreePull: jest.fn(),
    buyPull: jest.fn(),
    redeem: jest.fn(),
  },
  shopApi: { getInventory: jest.fn() },
}));

jest.mock("../../components/shop/FlairItemPreview", () => ({
  __esModule: true,
  default: ({ item }: { item: { name: string } }) => <span>{item.name}</span>,
}));

const { useAuth } = require("../../contexts/AuthContext");
const { useRequireAuth } = require("../../hooks/useRequireAuth");
const { gachaApi, shopApi } = require("../../services/api");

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

const plainHat = makeItem("i1", "Plain Hat", "Common");
const goldenCrown = makeItem("i2", "Golden Crown", "Rare");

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
      { rarity: "Rare", items: [goldenCrown] },
      { rarity: "Common", items: [plainHat] },
    ],
  },
  config,
  ...extra,
});

const memberPayload = (extra: Record<string, unknown> = {}) =>
  bannerPayload({
    pointsBalance: 250,
    ticketBalance: 0,
    freePullAvailable: true,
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
  if (state.loading) {
    gachaApi.getBanner.mockReturnValue(new Promise(() => {}));
  } else if (state.error) {
    gachaApi.getBanner.mockRejectedValue(new Error(state.error));
  } else {
    gachaApi.getBanner.mockResolvedValue(state.data);
  }
};

const mockInventory = (ownedIds: string[] = []) => {
  shopApi.getInventory.mockResolvedValue({
    data: { purchasedItems: ownedIds.map((id) => ({ item: { _id: id } })) },
  });
};

const renderPage = async () => {
  render(<Gacha />);
  await screen.findByRole("heading", { name: "Spring Banner" });
  // Let the member's inventory fetch settle so its state update lands inside act().
  await act(async () => {
    await Promise.resolve();
  });
};

const pullResult = (extra: Record<string, unknown> = {}) => ({
  data: {
    item: plainHat,
    rarity: "Common",
    isDuplicate: false,
    ticketsGranted: 0,
    ...extra,
  },
});

beforeEach(() => {
  jest.resetAllMocks();
  useAuth.mockReturnValue(signedOut);
  mockInventory();
});

describe("Gacha banner page", () => {
  it("shows the banner name, items grouped by rarity, and the odds", async () => {
    mockBanner({ data: { data: bannerPayload() } });
    await renderPage();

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

  it("shows the odds before the items", async () => {
    mockBanner({ data: { data: bannerPayload() } });
    await renderPage();

    const oddsHeading = screen.getByRole("heading", { name: "Odds" });
    const itemsHeading = screen.getByRole("heading", {
      name: "Items on this banner",
    });
    expect(
      oddsHeading.compareDocumentPosition(itemsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows balances and the free-pull countdown for a signed-in member", async () => {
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
    await renderPage();

    const balances = screen.getByRole("region", { name: "Your balances" });
    expect(within(balances).getByText("250")).toBeInTheDocument();
    expect(within(balances).getByText("3")).toBeInTheDocument();
    expect(within(balances).getByText(/Renews in 3h/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
  });

  it("says the free pull is available when it is", async () => {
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
    await renderPage();

    expect(screen.getByText("Available")).toBeInTheDocument();
  });

  it.each([
    ["signed-out visitor", signedOut],
    ["guest", guest],
  ])(
    "shows a sign-in prompt and no balances or pull controls for a %s",
    async (_label, auth) => {
      useAuth.mockReturnValue(auth);
      mockBanner({ data: { data: bannerPayload() } });
      await renderPage();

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
      expect(shopApi.getInventory).not.toHaveBeenCalled();
    },
  );

  it("shows the no-banner message and next start with no controls", async () => {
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
      await screen.findByText("No banner is running right now."),
    ).toBeInTheDocument();
    expect(screen.getByText(/The next banner starts/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the no-banner message without a next start when none is scheduled", async () => {
    mockBanner({
      data: { data: { banner: null, config, nextBannerStartsAt: null } },
    });
    render(<Gacha />);

    expect(
      await screen.findByText("No banner is running right now."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/The next banner starts/),
    ).not.toBeInTheDocument();
  });

  it("does not require auth, so signed-out visitors are not redirected", async () => {
    mockBanner({ data: { data: bannerPayload() } });
    await renderPage();

    expect(useRequireAuth).not.toHaveBeenCalled();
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

  it("renders the error message when the fetch fails", async () => {
    mockBanner({ error: "Network down" });
    render(<Gacha />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Network down");
  });
});

describe("Gacha pulling and redeeming", () => {
  beforeEach(() => {
    useAuth.mockReturnValue(member);
  });

  const pullsRegion = () => screen.getByRole("region", { name: "Pulls" });

  it("claims the free pull, reveals the result, then shows the renewal state", async () => {
    gachaApi.getBanner
      .mockResolvedValueOnce({ data: memberPayload() })
      .mockResolvedValue({
        data: memberPayload({
          freePullAvailable: false,
          nextFreePullAt: future(5 * 3600 * 1000 + 5000),
        }),
      });
    gachaApi.claimFreePull.mockResolvedValue(pullResult());
    await renderPage();

    fireEvent.click(
      within(pullsRegion()).getByRole("button", { name: "Claim free pull" }),
    );

    const result = await screen.findByRole("region", { name: "Pull result" });
    expect(within(result).getByText("Plain Hat")).toBeInTheDocument();
    expect(within(result).getByText("Common")).toBeInTheDocument();
    expect(within(result).getByText("New item!")).toBeInTheDocument();

    await waitFor(() =>
      expect(
        within(pullsRegion()).getByRole("button", {
          name: "Free pull claimed",
        }),
      ).toBeDisabled(),
    );
    expect(within(pullsRegion()).getByText(/Renews in 5h/)).toBeInTheDocument();
    expect(gachaApi.claimFreePull).toHaveBeenCalledTimes(1);
  });

  it("disables the free pull with a renewal countdown once claimed", async () => {
    mockBanner({
      data: {
        data: memberPayload({
          freePullAvailable: false,
          nextFreePullAt: future(2 * 3600 * 1000 + 5000),
        }),
      },
    });
    await renderPage();

    expect(
      within(pullsRegion()).getByRole("button", { name: "Free pull claimed" }),
    ).toBeDisabled();
    expect(within(pullsRegion()).getByText(/Renews in 2h/)).toBeInTheDocument();
  });

  it("requires confirming a paid pull and shows the cost and balance after", async () => {
    mockBanner({ data: { data: memberPayload() } });
    gachaApi.buyPull.mockResolvedValue(
      pullResult({ item: goldenCrown, rarity: "Rare" }),
    );
    await renderPage();

    fireEvent.click(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(gachaApi.buyPull).not.toHaveBeenCalled();
    expect(within(dialog).getByTestId("pull-cost")).toHaveTextContent("100");
    expect(within(dialog).getByTestId("pull-balance")).toHaveTextContent("250");
    expect(within(dialog).getByTestId("pull-balance-after")).toHaveTextContent(
      "150",
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Confirm pull" }),
    );

    const result = await screen.findByRole("region", { name: "Pull result" });
    expect(within(result).getByText("Golden Crown")).toBeInTheDocument();
    expect(gachaApi.buyPull).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("cancelling the confirmation does not spend points", async () => {
    mockBanner({ data: { data: memberPayload() } });
    await renderPage();

    fireEvent.click(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    );
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gachaApi.buyPull).not.toHaveBeenCalled();
  });

  it("disables the paid pull and shows the shortfall when points are short", async () => {
    mockBanner({ data: { data: memberPayload({ pointsBalance: 40 }) } });
    await renderPage();

    expect(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    ).toBeDisabled();
    expect(
      within(pullsRegion()).getByText("60 more points needed"),
    ).toBeInTheDocument();
  });

  it("shows the tickets granted for a duplicate result", async () => {
    mockBanner({ data: { data: memberPayload() } });
    gachaApi.claimFreePull.mockResolvedValue(
      pullResult({
        item: goldenCrown,
        rarity: "Rare",
        isDuplicate: true,
        ticketsGranted: 5,
      }),
    );
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Claim free pull" }));

    const result = await screen.findByRole("region", { name: "Pull result" });
    expect(
      within(result).getByText("Duplicate: +5 tickets"),
    ).toBeInTheDocument();
    expect(within(result).queryByText("New item!")).not.toBeInTheDocument();
  });

  it("shows the server error, leaves state unchanged, and allows a retry", async () => {
    mockBanner({ data: { data: memberPayload() } });
    gachaApi.claimFreePull
      .mockRejectedValueOnce(
        new Error("You already claimed your free pull today"),
      )
      .mockResolvedValueOnce(pullResult());
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Claim free pull" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You already claimed your free pull today",
    );
    expect(
      screen.queryByRole("region", { name: "Pull result" }),
    ).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Claim free pull" });
    expect(retry).toBeEnabled();

    fireEvent.click(retry);

    expect(
      await screen.findByRole("region", { name: "Pull result" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(gachaApi.claimFreePull).toHaveBeenCalledTimes(2);
  });

  it("shows an error when a paid pull fails and keeps the button available", async () => {
    mockBanner({ data: { data: memberPayload() } });
    gachaApi.buyPull.mockRejectedValue(new Error("Not enough points"));
    await renderPage();

    fireEvent.click(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    );
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Confirm pull",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not enough points",
    );
    expect(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    ).toBeEnabled();
  });

  it("disables controls while a request is in flight and fires only one request", async () => {
    mockBanner({ data: { data: memberPayload({ ticketBalance: 50 }) } });
    let resolvePull: (value: unknown) => void = () => {};
    gachaApi.claimFreePull.mockReturnValue(
      new Promise((resolve) => {
        resolvePull = resolve;
      }),
    );
    await renderPage();

    const claim = screen.getByRole("button", { name: "Claim free pull" });
    fireEvent.click(claim);
    fireEvent.click(claim);

    await waitFor(() => expect(claim).toBeDisabled());
    expect(
      within(pullsRegion()).getByRole("button", {
        name: "Pull for 100 points",
      }),
    ).toBeDisabled();
    screen
      .getAllByRole("button", { name: /^Redeem/ })
      .forEach((button) => expect(button).toBeDisabled());
    expect(gachaApi.claimFreePull).toHaveBeenCalledTimes(1);

    resolvePull(pullResult());
    expect(
      await screen.findByRole("region", { name: "Pull result" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("region", { name: "Pull result" })).toHaveLength(
      1,
    );
  });

  it("lists redeemable items with their ticket cost and disables owned items with the reason", async () => {
    mockBanner({ data: { data: memberPayload({ ticketBalance: 20 }) } });
    mockInventory(["i1"]);
    await renderPage();

    const list = screen.getByRole("region", { name: "Redeem tickets" });
    const owned = await within(list).findByTestId("redeem-item-i1");
    await waitFor(() =>
      expect(
        within(owned).getByRole("button", { name: /^Redeem/ }),
      ).toBeDisabled(),
    );
    expect(
      within(owned).getByText("You already own this item"),
    ).toBeInTheDocument();

    const tooExpensive = within(list).getByTestId("redeem-item-i2");
    expect(
      within(tooExpensive).getByRole("button", { name: /^Redeem/ }),
    ).toBeDisabled();
    expect(
      within(tooExpensive).getByText("30 more tickets needed"),
    ).toBeInTheDocument();
  });

  it("redeems tickets for a chosen item and shows the result", async () => {
    gachaApi.getBanner
      .mockResolvedValueOnce({ data: memberPayload({ ticketBalance: 60 }) })
      .mockResolvedValue({ data: memberPayload({ ticketBalance: 10 }) });
    gachaApi.redeem.mockResolvedValue({
      data: { item: goldenCrown, rarity: "Rare", ticketsSpent: 50 },
    });
    await renderPage();

    const row = screen.getByTestId("redeem-item-i2");
    expect(within(row).getByText("50 tickets")).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: /^Redeem/ }));

    const result = await screen.findByRole("region", { name: "Pull result" });
    expect(within(result).getByText("Golden Crown")).toBeInTheDocument();
    expect(
      within(result).getByText("Redeemed for 50 tickets"),
    ).toBeInTheDocument();
    expect(gachaApi.redeem).toHaveBeenCalledWith("i2");
  });

  it("keeps offering pulls when the member already owns every item", async () => {
    mockBanner({ data: { data: memberPayload() } });
    mockInventory(["i1", "i2"]);
    await renderPage();

    expect(
      screen.getByRole("button", { name: "Claim free pull" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Pull for 100 points" }),
    ).toBeEnabled();
  });
});
