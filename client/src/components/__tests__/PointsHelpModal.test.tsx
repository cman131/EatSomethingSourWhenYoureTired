import React from 'react';
import { render, screen, within, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import PointsHelpModal from '../PointsHelpModal';

jest.mock('../../hooks/useApi', () => ({
  useApi: jest.fn(),
}));

jest.mock('../../services/api', () => ({
  pointsApi: { getConfig: jest.fn() },
  gachaApi: { getBanner: jest.fn() },
}));

const { useApi } = require('../../hooks/useApi');
const { pointsApi, gachaApi } = require('../../services/api');

type ApiState = { data: unknown; loading: boolean; error: string | null };

const mockGachaConfig = {
  rarities: ['common', 'rare', 'epic'],
  odds: { common: 0.7, rare: 0.25, epic: 0.05 },
  paidPullCost: 25,
  duplicateTicketsByRarity: { common: 1, rare: 3, epic: 8 },
  ticketRedemptionCostByRarity: { common: 10, rare: 30, epic: 80 },
};

// The modal makes two useApi calls: points config and the gacha banner payload (which carries the
// public gacha config). Route each one to its own state by the api function it was given.
function mockApis(points: ApiState, gacha: ApiState) {
  useApi.mockImplementation((apiCall: unknown) =>
    apiCall === gachaApi.getBanner ? gacha : points
  );
}

const gachaLoaded = (config: unknown = mockGachaConfig): ApiState => ({
  data: { data: { banner: null, config } },
  loading: false,
  error: null,
});

const mockConfig = {
  gamePlacementAmounts: { 1: 10, 2: 7, 3: 4, 4: 2 },
  gameSubmittedAmount: 2,
  gameVerifiedAmount: 1,
  gameDailyCap: 60,
  gameDailyWindowHours: 24,
  repeatGroupMaxGames: 6,
  repeatGroupWindowDays: 7,
  tournamentParticipationAmount: 15,
  tournamentPlacementAmounts: [200, 100, 70, 50],
  rankedQualificationAmount: 10,
  rankedPlacementAmounts: [150, 100, 50],
  quizCompletionAmount: 1,
  quizWeeklyCapCount: 5,
  weeklyStreakAmounts: [2, 3, 4, 5],
};

function mockLoaded(data: unknown = mockConfig, gacha: ApiState = gachaLoaded()) {
  mockApis({ data: { data }, loading: false, error: null }, gacha);
}

function expectRowPoints(sectionName: string, label: string, points: string) {
  const section = screen.getByRole('region', { name: sectionName });
  const row = within(section).getByText(label).closest('tr') as HTMLElement;
  expect(within(row).getByText(points)).toBeInTheDocument();
}

describe('PointsHelpModal', () => {
  test('renders the modal heading', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expect(screen.getByText('How to Earn Points')).toBeInTheDocument();
  });

  test('shows a loading state while fetching config', () => {
    const pending = { data: null, loading: true, error: null };
    mockApis(pending, pending);
    render(<PointsHelpModal onClose={jest.fn()} />);
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  test('shows an error state when the config fetch fails', () => {
    const failed = { data: null, loading: false, error: 'network error' };
    mockApis(failed, failed);
    render(<PointsHelpModal onClose={jest.fn()} />);
    expect(screen.getByText(/failed to load/i)).toBeInTheDocument();
  });

  test('renders all six section headings once loaded', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expect(screen.getByRole('heading', { name: 'Games' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tournaments' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ranked League' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Limits' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quizzes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Weekly Streak' })).toBeInTheDocument();
  });

  test.each([
    ['1st place', '+10'],
    ['2nd place', '+7'],
    ['3rd place', '+4'],
    ['4th place', '+2'],
    ['Submit a game', '+2'],
    ['Verify a game', '+1'],
  ])('Games section: %s awards %s', (label, points) => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expectRowPoints('Games', label, points);
  });

  test.each([
    ['Participate', '+15'],
    ['1st place', '+200'],
    ['2nd place', '+100'],
    ['3rd place', '+70'],
    ['4th place', '+50'],
  ])('Tournaments section: %s awards %s', (label, points) => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expectRowPoints('Tournaments', label, points);
  });

  test('Ranked League section awards qualify points for reaching the leaderboard', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expectRowPoints('Ranked League', 'Qualify for the leaderboard', '+10');
  });

  test('Quizzes section shows the amount and the weekly cap', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    expectRowPoints('Quizzes', 'Complete a quiz', '+1');
    expect(screen.getByText(/5 points per week/i)).toBeInTheDocument();
  });

  test('Weekly Streak section mentions the escalating amounts and the cap', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    const section = screen.getByRole('region', { name: 'Weekly Streak' });
    expect(within(section).getByText(/\+2/)).toBeInTheDocument();
    expect(within(section).getByText(/capped at \+5/i)).toBeInTheDocument();
  });

  test('Limits section explains the game caps and that tournament awards are not limited', () => {
    mockLoaded();
    render(<PointsHelpModal onClose={jest.fn()} />);
    const section = screen.getByRole('region', { name: 'Limits' });
    expect(within(section).getByText(/\b60 game points\b/i)).toBeInTheDocument();
    expect(within(section).getByText(/24-hour period/i)).toBeInTheDocument();
    expect(within(section).getByText(/same set of registered players/i)).toBeInTheDocument();
    expect(within(section).getByText(/guests don't count/i)).toBeInTheDocument();
    expect(within(section).getByText(/\b6 games\b/i)).toBeInTheDocument();
    expect(within(section).getByText(/7 days/i)).toBeInTheDocument();
    expect(within(section).getByText(/award no points/i)).toBeInTheDocument();
    expect(within(section).getByText(/tournament awards are not limited/i)).toBeInTheDocument();
  });

  describe('Gacha pulls and tickets section', () => {
    function renderGachaSection(config: unknown = mockGachaConfig) {
      mockLoaded(mockConfig, gachaLoaded(config));
      render(<PointsHelpModal onClose={jest.fn()} />);
      return screen.getByRole('region', { name: 'Gacha pulls and tickets' });
    }

    test('has its own heading', () => {
      renderGachaSection();
      expect(screen.getByRole('heading', { name: 'Gacha pulls and tickets' })).toBeInTheDocument();
    });

    test('explains the free daily pull and shows the paid pull cost from the config', () => {
      const section = renderGachaSection();
      expect(within(section).getByText(/one free pull per day/i)).toBeInTheDocument();
      expect(within(section).getByText(/25 points/i)).toBeInTheDocument();
    });

    test('never hardcodes the cost: a different configured cost is what is shown', () => {
      const section = renderGachaSection({ ...mockGachaConfig, paidPullCost: 40 });
      expect(within(section).getByText(/40 points/i)).toBeInTheDocument();
      expect(within(section).queryByText(/25 points/i)).not.toBeInTheDocument();
    });

    test.each([
      ['common', '1'],
      ['rare', '3'],
      ['epic', '8'],
    ])('a duplicate %s pull is worth %s ticket(s)', (rarity, tickets) => {
      const section = renderGachaSection();
      const row = within(section).getByText(new RegExp(`^${rarity}$`, 'i')).closest('tr') as HTMLElement;
      expect(within(row).getByText(tickets)).toBeInTheDocument();
    });

    test.each([
      ['common', '10'],
      ['rare', '30'],
      ['epic', '80'],
    ])('redeeming a %s item costs %s tickets', (rarity, cost) => {
      const section = renderGachaSection();
      const row = within(section).getByText(new RegExp(`^${rarity}$`, 'i')).closest('tr') as HTMLElement;
      expect(within(row).getByText(cost)).toBeInTheDocument();
    });

    test('explains that duplicates become tickets that can be redeemed for a chosen item', () => {
      const section = renderGachaSection();
      expect(within(section).getByText(/pull an item you already own/i)).toBeInTheDocument();
      expect(within(section).getByText(/redeem tickets/i)).toBeInTheDocument();
    });

    test('is left out, without breaking the rest of the modal, while the gacha config is loading', () => {
      mockLoaded(mockConfig, { data: null, loading: true, error: null });
      render(<PointsHelpModal onClose={jest.fn()} />);
      expect(screen.queryByRole('region', { name: 'Gacha pulls and tickets' })).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Games' })).toBeInTheDocument();
    });

    test('is left out, without breaking the rest of the modal, when the gacha config fails', () => {
      mockLoaded(mockConfig, { data: null, loading: false, error: 'network error' });
      render(<PointsHelpModal onClose={jest.fn()} />);
      expect(screen.queryByRole('region', { name: 'Gacha pulls and tickets' })).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Games' })).toBeInTheDocument();
    });
  });

  test('calls onClose when the X button is clicked', () => {
    mockLoaded();
    const onClose = jest.fn();
    render(<PointsHelpModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('calls onClose when the backdrop is clicked', () => {
    mockLoaded();
    const onClose = jest.fn();
    render(<PointsHelpModal onClose={onClose} />);
    fireEvent.click(screen.getByTestId('modal-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('does not call onClose when the modal content is clicked', () => {
    mockLoaded();
    const onClose = jest.fn();
    render(<PointsHelpModal onClose={onClose} />);
    fireEvent.click(screen.getByText('How to Earn Points'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
