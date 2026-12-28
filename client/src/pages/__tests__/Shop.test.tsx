import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import Shop from '../Shop';
import { ShopItem, ShopCatalog, PurchasedItem, EquippedFlair } from '../../services/api';

jest.mock('react-router-dom', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

jest.mock('../../hooks/useRequireAuth', () => ({
  useRequireAuth: jest.fn(),
}));

jest.mock('../../hooks/useApi', () => ({
  useApi: jest.fn(),
}));

jest.mock('../../services/api', () => ({
  shopApi: {
    getCatalog: jest.fn(),
    getInventory: jest.fn(),
    purchase: jest.fn(),
    equip: jest.fn(),
  },
}));

const { useApi } = require('../../hooks/useApi');
const { shopApi } = require('../../services/api');

const mockCatalog = {
  nameColor: [
    { _id: 'item1', name: 'Jade Green', description: 'A jade green', category: 'nameColor', cost: 250, value: 'text-emerald-600', tier: 'mid', sortOrder: 4, isActive: true } as ShopItem,
    { _id: 'item2', name: 'Crimson Dragon', description: 'A crimson color', category: 'nameColor', cost: 600, value: 'text-red-600', tier: 'premium', sortOrder: 7, isActive: true } as ShopItem,
  ],
  nameIcon: [
    { _id: 'item3', name: 'Dragon', description: 'A dragon', category: 'nameIcon', cost: 300, value: '🐉', tier: 'mid', sortOrder: 6, isActive: true } as ShopItem,
  ],
  profileBorder: [],
  title: [],
};

const mockInventory = {
  purchasedItems: [] as PurchasedItem[],
  equippedFlair: { nameColor: null, nameIcon: null, profileBorder: null, title: null } as EquippedFlair,
  pointsBalance: 500,
};

function mockShopUseApi(catalog: ShopCatalog = mockCatalog, inventory = mockInventory) {
  let callCount = 0;
  useApi.mockImplementation(() => {
    callCount++;
    return callCount % 2 === 1
      ? { data: { data: catalog }, loading: false, error: null }
      : { data: { data: inventory }, loading: false, error: null };
  });
}

describe('Shop page', () => {
  beforeEach(() => {
    mockShopUseApi();
  });

  test('shows loading state initially', () => {
    useApi.mockImplementation(() => ({ data: null, loading: true, error: null }));

    render(<Shop />);

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  test('renders category tabs', () => {
    render(<Shop />);

    expect(screen.getByRole('button', { name: /name effects/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /icons/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /borders/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /titles/i })).toBeInTheDocument();
  });

  describe('profile backdrops', () => {
    const backdropItem = {
      _id: 'backdrop1',
      name: 'Fuji Dawn',
      description: 'First light over the mountain',
      category: 'profileBackdrop' as const,
      cost: 125,
      value: 'flair-backdrop-fuji',
      tier: 'mid' as const,
      sortOrder: 4,
      isActive: true,
    } as ShopItem;
    const catalogWithBackdrop = { ...mockCatalog, profileBackdrop: [backdropItem] };

    test('renders a Backdrops tab', () => {
      render(<Shop />);

      expect(screen.getByRole('button', { name: /backdrops/i })).toBeInTheDocument();
    });

    test('lists backdrop items with a swatch of their class', () => {
      mockShopUseApi(catalogWithBackdrop);
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /backdrops/i }));

      const card = screen.getByTestId('flair-item-card-backdrop1');
      expect(card).toHaveTextContent('Fuji Dawn');
      expect(card.querySelector('.flair-backdrop-fuji')).not.toBeNull();
    });

    test('the preview has no backdrop until one is equipped or hovered', () => {
      mockShopUseApi(catalogWithBackdrop);
      render(<Shop />);

      expect(screen.queryByTestId('preview-backdrop')).not.toBeInTheDocument();
    });

    test('hovering a backdrop item shows it in the preview banner', () => {
      mockShopUseApi(catalogWithBackdrop);
      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /backdrops/i }));

      fireEvent.mouseEnter(screen.getByTestId('flair-item-card-backdrop1'));

      expect(screen.getByTestId('preview-backdrop')).toHaveClass('flair-backdrop-fuji');
    });

    test('an equipped backdrop shows in the preview without hovering', () => {
      mockShopUseApi(catalogWithBackdrop, {
        ...mockInventory,
        equippedFlair: { ...mockInventory.equippedFlair, profileBackdrop: 'flair-backdrop-fuji' },
      });
      render(<Shop />);

      expect(screen.getByTestId('preview-backdrop')).toHaveClass('flair-backdrop-fuji');
    });

    test('equips an owned backdrop into the profileBackdrop slot', async () => {
      shopApi.equip.mockResolvedValue({});
      mockShopUseApi(catalogWithBackdrop, {
        ...mockInventory,
        purchasedItems: [{ item: backdropItem, purchasedAt: '2024-01-01' }],
      });
      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /backdrops/i }));

      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith('backdrop1', 'profileBackdrop'));
    });
  });

  test('displays items for the active tab', () => {
    render(<Shop />);

    expect(screen.getByText('Jade Green')).toBeInTheDocument();
    expect(screen.getByText('Crimson Dragon')).toBeInTheDocument();
  });

  test('switches to Icons tab and shows icon items', () => {
    render(<Shop />);

    fireEvent.click(screen.getByRole('button', { name: /icons/i }));

    expect(screen.getByText('Dragon')).toBeInTheDocument();
    expect(screen.queryByText('Jade Green')).not.toBeInTheDocument();
  });

  test('shows points balance', () => {
    render(<Shop />);

    expect(screen.getByText(/500/)).toBeInTheDocument();
  });

  test('links the points balance to the points history page', () => {
    render(<Shop />);

    const link = screen.getByRole('link', { name: /points history/i });
    expect(link).toHaveAttribute('href', '/points');
    expect(link).toHaveTextContent('500');
  });

  test('shows Buy button with cost for unowned items', () => {
    render(<Shop />);

    const buyButtons = screen.getAllByRole('button', { name: /buy/i });
    expect(buyButtons.length).toBeGreaterThan(0);
    expect(screen.getAllByText('250')[0]).toBeInTheDocument();
  });

  test('shows Equip button for owned unequipped items', () => {
    const ownedItem = mockCatalog.nameColor[0];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
    });

    render(<Shop />);

    expect(screen.getByRole('button', { name: /equip/i })).toBeInTheDocument();
  });

  test('shows Equipped badge for currently equipped item', () => {
    const ownedItem = mockCatalog.nameColor[0];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
      equippedFlair: { nameColor: ownedItem.value, nameIcon: null, profileBorder: null, title: null },
    });

    render(<Shop />);

    expect(screen.getByText(/equipped/i)).toBeInTheDocument();
  });

  test('clicking Equip on an owned item equips it by id', async () => {
    shopApi.equip.mockReset();
    shopApi.equip.mockResolvedValue({});
    const ownedItem = mockCatalog.nameColor[0];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
    });

    render(<Shop />);
    fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

    await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith('item1', 'nameColor'));
    expect(await screen.findByText('Equipped Jade Green!')).toBeInTheDocument();
  });

  test('shows the error message and no success banner when equipping fails', async () => {
    shopApi.equip.mockReset();
    shopApi.equip.mockRejectedValue(new Error('boom'));
    const ownedItem = mockCatalog.nameColor[0];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
    });

    render(<Shop />);
    fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

    expect(await screen.findByText('boom')).toBeInTheDocument();
    expect(screen.queryByText(/^Equipped /)).toBeNull();
  });

  test('clicking Equipped unequips the item', async () => {
    shopApi.equip.mockReset();
    shopApi.equip.mockResolvedValue({});
    const ownedItem = mockCatalog.nameColor[0];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
      equippedFlair: { nameColor: ownedItem.value, nameIcon: null, profileBorder: null, title: null },
    });

    render(<Shop />);
    fireEvent.click(screen.getByRole('button', { name: /equipped/i }));

    await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith(null, 'nameColor'));
    expect(await screen.findByText('Unequipped Jade Green')).toBeInTheDocument();
  });

  test('only the item whose value is equipped shows the Equipped badge', () => {
    const ownedA = mockCatalog.nameColor[0];
    const ownedB = mockCatalog.nameColor[1];
    mockShopUseApi(mockCatalog, {
      ...mockInventory,
      purchasedItems: [
        { item: ownedA, purchasedAt: '2026-01-01' },
        { item: ownedB, purchasedAt: '2026-01-01' },
      ],
      equippedFlair: { nameColor: ownedA.value, nameIcon: null, profileBorder: null, title: null },
    });

    render(<Shop />);

    expect(screen.getAllByRole('button', { name: /equipped/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^equip$/i })).toHaveLength(1);
  });

  test('a premium name color previews with sparkles', () => {
    const catalog = {
      ...mockCatalog,
      nameColor: [
        { _id: 'gold1', name: 'Mahjong Gold', description: 'Gold', category: 'nameColor', cost: 300, value: 'flair-color-gold', tier: 'premium', sortOrder: 1, isActive: true } as ShopItem,
      ],
    };
    mockShopUseApi(catalog);

    render(<Shop />);

    const card = screen.getByTestId('flair-item-card-gold1');
    // eslint-disable-next-line testing-library/no-node-access -- sparkles are decorative aria-hidden spans with no accessible query
    expect(card.querySelectorAll('.flair-sparkle')).toHaveLength(3);
  });

  test('hovering a premium name color shows sparkles in the preview', () => {
    const catalog = {
      ...mockCatalog,
      nameColor: [
        { _id: 'gold1', name: 'Mahjong Gold', description: 'Gold', category: 'nameColor', cost: 300, value: 'flair-color-gold', tier: 'premium', sortOrder: 1, isActive: true } as ShopItem,
      ],
    };
    mockShopUseApi(catalog);

    render(<Shop />);
    fireEvent.mouseEnter(screen.getByTestId('flair-item-card-gold1'));

    const previewBox = screen.getByTestId('preview-box');
    // eslint-disable-next-line testing-library/no-node-access -- sparkles are decorative aria-hidden elements with no accessible query
    expect(previewBox.querySelectorAll('.flair-sparkle')).toHaveLength(3);
    const nameSpan = screen.getByText('Your Name');
    expect(nameSpan).toHaveClass('flair-color-gold');
    expect(nameSpan).not.toHaveClass('text-gray-900');
  });

  test('a mid icon previews with the shared glow class', () => {
    mockShopUseApi();
    render(<Shop />);

    fireEvent.click(screen.getByRole('button', { name: /icons/i }));

    const card = screen.getByTestId('flair-item-card-item3');
    // eslint-disable-next-line testing-library/no-node-access -- the glow class sits on a decorative aria-hidden span with no accessible query
    expect(card.querySelector('.flair-icon-glow')).toBeInTheDocument();
  });

  describe('purchase flow', () => {
    const richInventory = { ...mockInventory, pointsBalance: 1000 };

    // First Buy button on the default Name Effects tab belongs to Jade Green (item1, 250 points)
    const clickBuyOnJadeGreen = () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^buy$/i })[0]);
    };

    beforeEach(() => {
      shopApi.purchase.mockReset();
      mockShopUseApi(mockCatalog, richInventory);
    });

    test('clicking Buy asks for confirmation naming the item, its cost and the resulting balance', () => {
      render(<Shop />);

      clickBuyOnJadeGreen();

      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Jade Green')).toBeInTheDocument();
      expect(within(dialog).getByText(/cost/i)).toHaveTextContent('250');
      expect(within(dialog).getByText(/balance after purchase/i)).toHaveTextContent('750');
      expect(shopApi.purchase).not.toHaveBeenCalled();
    });

    test('Cancel closes the confirmation without purchasing', () => {
      render(<Shop />);

      clickBuyOnJadeGreen();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shopApi.purchase).not.toHaveBeenCalled();
    });

    test('confirming purchases the item and announces success as a status', async () => {
      shopApi.purchase.mockResolvedValue({});
      render(<Shop />);

      clickBuyOnJadeGreen();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm purchase/i }));

      await waitFor(() => expect(shopApi.purchase).toHaveBeenCalledWith('item1'));
      expect(await screen.findByRole('status')).toHaveTextContent('Purchased Jade Green!');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('shows the server message as an alert when the purchase is rejected', async () => {
      shopApi.purchase.mockRejectedValue(new Error('You already own this item'));
      render(<Shop />);

      clickBuyOnJadeGreen();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm purchase/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('You already own this item');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    test('falls back to the generic message when the error has no message', async () => {
      shopApi.purchase.mockRejectedValue(new Error(''));
      render(<Shop />);

      clickBuyOnJadeGreen();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm purchase/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Purchase failed. Please try again.');
    });

    test('disables the confirm button and sends one request while the purchase is pending', async () => {
      shopApi.purchase.mockReturnValue(new Promise(() => {}));
      render(<Shop />);

      clickBuyOnJadeGreen();
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: /confirm purchase/i }));

      const pendingButton = await within(dialog).findByRole('button', { name: /purchasing/i });
      expect(pendingButton).toBeDisabled();
      fireEvent.click(pendingButton);
      expect(shopApi.purchase).toHaveBeenCalledTimes(1);
    });
  });

  describe('equip feedback', () => {
    const ownedItem = mockCatalog.nameColor[0];
    const ownedInventory = {
      ...mockInventory,
      purchasedItems: [{ item: ownedItem, purchasedAt: '2026-01-01' }],
    };

    beforeEach(() => {
      shopApi.equip.mockReset();
      mockShopUseApi(mockCatalog, ownedInventory);
    });

    test('shows the server message as an alert when equipping is rejected', async () => {
      shopApi.equip.mockRejectedValue(new Error('You do not own this item'));
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('You do not own this item');
    });

    test('falls back to the generic message when the equip error has no message', async () => {
      shopApi.equip.mockRejectedValue(new Error(''));
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Failed to equip item. Please try again.');
    });

    test('announces a successful equip as a status', async () => {
      shopApi.equip.mockResolvedValue({});
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      expect(await screen.findByRole('status')).toHaveTextContent('Equipped Jade Green!');
    });

    test('disables equip buttons and sends one request while an equip is pending', async () => {
      shopApi.equip.mockReturnValue(new Promise(() => {}));
      render(<Shop />);

      const equipButton = screen.getByRole('button', { name: /^equip$/i });
      fireEvent.click(equipButton);

      await waitFor(() => expect(equipButton).toBeDisabled());
      fireEvent.click(equipButton);
      expect(shopApi.equip).toHaveBeenCalledTimes(1);
    });
  });

  describe('retired items', () => {
    const retiredColor = { _id: 'retired1', name: 'Old Teal', description: 'No longer sold', category: 'nameColor', cost: 150, value: 'text-teal-600', tier: 'mid', sortOrder: 9, isActive: false } as ShopItem;
    const retiredTitle = { _id: 'retiredTitle1', name: 'Founding Player', description: 'No longer sold', category: 'title', cost: 500, value: 'Founding Player', tier: 'premium', sortOrder: 9, isActive: false } as ShopItem;
    const noFlair: EquippedFlair = { nameColor: null, nameIcon: null, profileBorder: null, title: null };

    test('lists an owned item missing from the catalog under "Owned (retired)" with Equip and no Buy', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredColor, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);

      expect(screen.getByRole('heading', { name: /owned \(retired\)/i })).toBeInTheDocument();
      const card = screen.getByTestId('flair-item-card-retired1');
      expect(card).toHaveTextContent('Old Teal');
      expect(screen.getAllByRole('button', { name: /^equip$/i })).toHaveLength(1);
      // Only the two catalog items are buyable
      expect(screen.getAllByRole('button', { name: /^buy$/i })).toHaveLength(2);
    });

    test('equips a retired item by id', async () => {
      shopApi.equip.mockReset();
      shopApi.equip.mockResolvedValue({});
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredColor, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith('retired1', 'nameColor'));
      expect(await screen.findByText('Equipped Old Teal!')).toBeInTheDocument();
    });

    test('unequips an equipped retired item', async () => {
      shopApi.equip.mockReset();
      shopApi.equip.mockResolvedValue({});
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredColor, purchasedAt: '2026-01-01' }],
        equippedFlair: { ...noFlair, nameColor: retiredColor.value },
      });

      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /equipped/i }));

      await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith(null, 'nameColor'));
      expect(await screen.findByText('Unequipped Old Teal')).toBeInTheDocument();
    });

    test('only shows retired items that belong to the active tab', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);

      expect(screen.queryByRole('heading', { name: /owned \(retired\)/i })).not.toBeInTheDocument();
      expect(screen.queryByTestId('flair-item-card-retiredTitle1')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /titles/i }));

      expect(screen.getByRole('heading', { name: /owned \(retired\)/i })).toBeInTheDocument();
      expect(screen.getByTestId('flair-item-card-retiredTitle1')).toBeInTheDocument();
    });

    test('shows the retired item instead of the empty message when the catalog tab is empty', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /titles/i }));

      expect(screen.queryByText(/no items available/i)).not.toBeInTheDocument();
    });

    test('does not list an owned catalog item as retired', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: mockCatalog.nameColor[0], purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);

      expect(screen.queryByRole('heading', { name: /owned \(retired\)/i })).not.toBeInTheDocument();
      expect(screen.getAllByText('Jade Green')).toHaveLength(1);
    });

    test('tolerates a purchase whose item no longer exists', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [
          { item: null, purchasedAt: '2026-01-01' } as unknown as PurchasedItem,
          { item: mockCatalog.nameColor[0], purchasedAt: '2026-01-01' },
        ],
      });

      render(<Shop />);

      expect(screen.getByRole('button', { name: /^equip$/i })).toBeInTheDocument();
    });

    test('shows an equipped retired title in the preview', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredTitle, purchasedAt: '2026-01-01' }],
        equippedFlair: { ...noFlair, title: retiredTitle.value },
      });

      render(<Shop />);

      expect(screen.getByTestId('preview-title-badge')).toBeInTheDocument();
    });

    test('hovering a retired item previews it', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: retiredColor, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      const nameSpan = screen.getByText('Your Name');
      expect(nameSpan).not.toHaveClass('text-teal-600');

      fireEvent.mouseEnter(screen.getByTestId('flair-item-card-retired1'));

      expect(nameSpan).toHaveClass('text-teal-600');
    });
  });

  describe('hover preview', () => {
    test('hovering a nameColor item applies the color class and removes text-gray-900 from the preview name', () => {
      mockShopUseApi(); // default catalog: nameColor[0] has value 'text-emerald-600'
      render(<Shop />);

      // Before hover — span has the fallback text-gray-900
      const nameSpan = screen.getByText('Your Name');
      expect(nameSpan).toHaveClass('text-gray-900');

      // Fire hover on 'Jade Green' (value: 'text-emerald-600')
      const itemCard = screen.getByTestId('flair-item-card-item1');
      fireEvent.mouseEnter(itemCard);

      // After hover — color class applied, text-gray-900 removed
      expect(nameSpan).toHaveClass('text-emerald-600');
      expect(nameSpan).not.toHaveClass('text-gray-900');
    });

    test('hovering a profileBorder item applies its class to the preview avatar', () => {
      const catalogWithBorder = {
        ...mockCatalog,
        profileBorder: [
          {
            _id: 'border1',
            name: 'Jade Ring',
            description: 'A jade ring',
            category: 'profileBorder' as const,
            cost: 250,
            value: 'flair-mid-jade',
            tier: 'mid' as const,
            sortOrder: 3,
            isActive: true,
          } as ShopItem,
        ],
      };
      mockShopUseApi(catalogWithBorder);
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /borders/i }));

      // Before hover — preview avatar wrapper has no border class
      const avatarDiv = screen.getByTestId('preview-avatar');
      expect(avatarDiv).not.toHaveClass('flair-mid-jade');

      // Fire hover
      const itemCard = screen.getByTestId('flair-item-card-border1');
      fireEvent.mouseEnter(itemCard);

      // After hover — preview avatar wrapper has the gradient border class
      expect(avatarDiv).toHaveClass('flair-mid-jade');
    });

    test('shows equipped title in preview without hovering a title item', () => {
      const catalogWithTitle = {
        ...mockCatalog,
        title: [
          {
            _id: 'title1',
            name: 'Chicken Farmer',
            description: 'A special title',
            category: 'title' as const,
            cost: 500,
            value: 'Chicken Farmer',
            tier: 'premium' as const,
            sortOrder: 1,
            isActive: true,
          } as ShopItem,
        ],
      };
      mockShopUseApi(catalogWithTitle, {
        ...mockInventory,
        equippedFlair: { nameColor: null, nameIcon: null, profileBorder: null, title: 'Chicken Farmer' },
      });
      render(<Shop />);

      // Default tab is nameColor — no title items visible in grid
      // The equipped title should still appear in the preview box
      expect(screen.queryByTestId('preview-title-badge')).toBeInTheDocument();
    });

    test('hovering a title item shows that title in the preview', () => {
      const catalogWithTitle = {
        ...mockCatalog,
        title: [
          {
            _id: 'title2',
            name: 'Chombo Chaser',
            description: 'A chaos title',
            category: 'title' as const,
            cost: 500,
            value: 'Chombo Chaser',
            tier: 'premium' as const,
            sortOrder: 2,
            isActive: true,
          } as ShopItem,
        ],
      };
      mockShopUseApi(catalogWithTitle);
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /titles/i }));

      expect(screen.queryByTestId('preview-title-badge')).not.toBeInTheDocument();

      // 'Chombo Chaser' appears as the item name in the card (exact text, no emoji)
      const itemCard = screen.getByTestId('flair-item-card-title2');
      fireEvent.mouseEnter(itemCard);

      expect(screen.queryByTestId('preview-title-badge')).toBeInTheDocument();
    });

    test('mid-tier title item renders with silver metallic badge in item grid', () => {
      const catalogWithMidTitle = {
        ...mockCatalog,
        title: [
          {
            _id: 'title-mid1',
            name: 'East Wind',
            description: 'The dealer seat',
            category: 'title' as const,
            cost: 250,
            value: 'East Wind',
            tier: 'mid' as const,
            sortOrder: 3,
            isActive: true,
          } as ShopItem,
        ],
      };
      mockShopUseApi(catalogWithMidTitle);
      render(<Shop />);

      fireEvent.click(screen.getByRole('button', { name: /titles/i }));

      const itemCard = screen.getByTestId('flair-item-card-title-mid1');
      const badge = itemCard.querySelector('.flair-title-mid');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent('East Wind');
    });
  });

  describe('earned items', () => {
    const earnedTitle = {
      _id: 'earned1',
      name: '🏆 Spring Open',
      description: 'Awarded for winning a tournament',
      category: 'title',
      cost: 0,
      value: '🏆 Spring Open',
      tier: 'prestige',
      acquisition: 'earned',
      sortOrder: 0,
      isActive: true,
    } as ShopItem;
    const retiredTitle = {
      _id: 'retiredTitle2',
      name: 'Founding Player',
      description: 'No longer sold',
      category: 'title',
      cost: 500,
      value: 'Founding Player',
      tier: 'premium',
      sortOrder: 9,
      isActive: false,
    } as ShopItem;

    const showTitles = () => fireEvent.click(screen.getByRole('button', { name: /titles/i }));

    test('lists an earned title under "Earned" with Equip and no Buy', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: earnedTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      showTitles();

      expect(screen.getByRole('heading', { name: /^earned$/i })).toBeInTheDocument();
      expect(screen.getByTestId('flair-item-card-earned1')).toHaveTextContent('🏆 Spring Open');
      expect(screen.getByRole('button', { name: /^equip$/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^buy$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /owned \(retired\)/i })).not.toBeInTheDocument();
    });

    test('keeps earned and retired titles in separate groups', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [
          { item: earnedTitle, purchasedAt: '2026-01-01' },
          { item: retiredTitle, purchasedAt: '2026-01-01' },
        ],
      });

      render(<Shop />);
      showTitles();

      expect(screen.getByRole('heading', { name: /^earned$/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /owned \(retired\)/i })).toBeInTheDocument();
    });

    test('shows the earned title instead of the empty message', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: earnedTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      showTitles();

      expect(screen.queryByText(/no items available in this category/i)).not.toBeInTheDocument();
    });

    test('equips an earned title by id', async () => {
      shopApi.equip.mockReset();
      shopApi.equip.mockResolvedValue({});
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: earnedTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      showTitles();
      fireEvent.click(screen.getByRole('button', { name: /^equip$/i }));

      await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith('earned1', 'title'));
    });

    test('renders an earned title with the prestige badge', () => {
      mockShopUseApi(mockCatalog, {
        ...mockInventory,
        purchasedItems: [{ item: earnedTitle, purchasedAt: '2026-01-01' }],
      });

      render(<Shop />);
      showTitles();

      const card = screen.getByTestId('flair-item-card-earned1');
      // eslint-disable-next-line testing-library/no-node-access -- the badge is a styled span with no accessible role
      expect(card.querySelector('.flair-title-prestige')).toBeInTheDocument();
    });
  });

  describe('gacha items', () => {
    const gachaColor = {
      _id: 'gacha1',
      name: 'Starlight',
      description: 'Limited banner color',
      category: 'nameColor',
      cost: 0,
      value: 'text-indigo-500',
      tier: 'premium',
      acquisition: 'gacha',
      rarity: 'rare',
      sortOrder: 0,
      isActive: true,
      availableUntil: '2020-01-01T00:00:00.000Z',
    } as ShopItem;
    const gachaSource = { kind: 'gacha' as const, refId: 'banner1', label: 'Winter Banner' };
    const gachaInventory = (overrides: Partial<typeof mockInventory> = {}) => ({
      ...mockInventory,
      purchasedItems: [{ item: gachaColor, purchasedAt: '2026-01-01', source: gachaSource }],
      ...overrides,
    });

    test('lists an owned gacha item under its own group with a badge and banner name, not as retired', () => {
      mockShopUseApi(mockCatalog, gachaInventory());

      render(<Shop />);

      expect(screen.getByRole('heading', { name: /gacha exclusives/i })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /owned \(retired\)/i })).not.toBeInTheDocument();
      const card = screen.getByTestId('flair-item-card-gacha1');
      expect(within(card).getByText(/gacha exclusive/i)).toBeInTheDocument();
      expect(within(card).getByText(/winter banner/i)).toBeInTheDocument();
    });

    test('still shows the gacha badge when the source has no banner name', () => {
      mockShopUseApi(mockCatalog, gachaInventory({
        purchasedItems: [{ item: gachaColor, purchasedAt: '2026-01-01' }],
      }));

      render(<Shop />);

      const card = screen.getByTestId('flair-item-card-gacha1');
      expect(within(card).getByText(/gacha exclusive/i)).toBeInTheDocument();
    });

    test('can equip a gacha item whose banner has ended', async () => {
      shopApi.equip.mockReset();
      shopApi.equip.mockResolvedValue({});
      mockShopUseApi(mockCatalog, gachaInventory());

      render(<Shop />);
      fireEvent.click(within(screen.getByTestId('flair-item-card-gacha1')).getByRole('button', { name: /^equip$/i }));

      await waitFor(() => expect(shopApi.equip).toHaveBeenCalledWith('gacha1', 'nameColor'));
    });

    test('shows an equipped gacha item as equipped', () => {
      mockShopUseApi(mockCatalog, gachaInventory({
        equippedFlair: { nameColor: gachaColor.value, nameIcon: null, profileBorder: null, title: null } as EquippedFlair,
      }));

      render(<Shop />);

      const card = screen.getByTestId('flair-item-card-gacha1');
      expect(within(card).getByRole('button', { name: /equipped/i })).toBeInTheDocument();
    });

    test('never shows a Buy button for a gacha item', () => {
      mockShopUseApi(mockCatalog, gachaInventory());

      render(<Shop />);

      const card = screen.getByTestId('flair-item-card-gacha1');
      expect(within(card).queryByRole('button', { name: /^buy$/i })).not.toBeInTheDocument();
    });

    test('keeps gacha, earned and retired items in separate groups', () => {
      const retiredColor = { _id: 'retired9', name: 'Old Teal', description: 'No longer sold', category: 'nameColor', cost: 150, value: 'text-teal-600', tier: 'mid', sortOrder: 9, isActive: false } as ShopItem;
      mockShopUseApi(mockCatalog, gachaInventory({
        purchasedItems: [
          { item: gachaColor, purchasedAt: '2026-01-01', source: gachaSource },
          { item: retiredColor, purchasedAt: '2026-01-01' },
        ],
      }));

      render(<Shop />);

      expect(screen.getByRole('heading', { name: /gacha exclusives/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /owned \(retired\)/i })).toBeInTheDocument();
      expect(within(screen.getByTestId('flair-item-card-retired9')).queryByText(/gacha exclusive/i)).not.toBeInTheDocument();
    });

    test('only shows gacha items that belong to the active tab', () => {
      mockShopUseApi(mockCatalog, gachaInventory());

      render(<Shop />);
      fireEvent.click(screen.getByRole('button', { name: /titles/i }));

      expect(screen.queryByRole('heading', { name: /gacha exclusives/i })).not.toBeInTheDocument();
      expect(screen.queryByTestId('flair-item-card-gacha1')).not.toBeInTheDocument();
    });
  });
});
