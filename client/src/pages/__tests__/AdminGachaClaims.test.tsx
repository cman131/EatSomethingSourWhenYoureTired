import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import AdminGachaClaims from '../AdminGachaClaims';

jest.mock('react-router-dom', () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to} />,
}));

jest.mock('../../hooks/useRequireAuth', () => ({
  useRequireAuth: jest.fn(),
}));

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../services/api', () => ({
  gachaApi: {
    getClaimCounts: jest.fn(),
  },
}));

import { useAuth } from '../../contexts/AuthContext';
import { gachaApi } from '../../services/api';

const mockUseAuth = useAuth as jest.Mock;
const mockGetClaimCounts = gachaApi.getClaimCounts as jest.Mock;

function setAuth(overrides: Record<string, unknown> = {}) {
  mockUseAuth.mockReturnValue({ user: { _id: 'admin-1', isAdmin: true, ...overrides } });
}

const buildCounts = (overrides: Record<string, unknown> = {}) => ({
  success: true,
  data: {
    daily: [
      { day: '2026-12-26', claimers: 3 },
      { day: '2026-12-27', claimers: 5 },
    ],
    weekly: [{ weekStart: '2026-12-21T00:00:00.000Z', claimers: 7 }],
    ...overrides,
  },
});

describe('AdminGachaClaims page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAuth();
    mockGetClaimCounts.mockResolvedValue(buildCounts());
  });

  test('redirects non-admins away without fetching', () => {
    setAuth({ isAdmin: false });

    render(<AdminGachaClaims />);

    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/');
    expect(mockGetClaimCounts).not.toHaveBeenCalled();
  });

  test('shows a loading state while the counts are fetched', async () => {
    mockGetClaimCounts.mockReturnValue(new Promise(() => {}));

    render(<AdminGachaClaims />);

    expect(await screen.findByText(/loading claim counts/i)).toBeInTheDocument();
  });

  test('requests the last 8 weeks by default', async () => {
    render(<AdminGachaClaims />);

    await screen.findByRole('table', { name: /daily distinct claimers/i });
    expect(mockGetClaimCounts).toHaveBeenCalledTimes(1);
    const { from, to } = mockGetClaimCounts.mock.calls[0][0];
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
    expect(days).toBe(56);
    expect(screen.getByLabelText('From')).toHaveValue(from);
    expect(screen.getByLabelText('To')).toHaveValue(to);
  });

  test('admin sees daily and weekly tables for the response', async () => {
    render(<AdminGachaClaims />);

    const daily = await screen.findByRole('table', { name: /daily distinct claimers/i });
    const weekly = screen.getByRole('table', { name: /weekly distinct claimers/i });

    expect(within(daily).getByRole('row', { name: /2026-12-26.*3/ })).toBeInTheDocument();
    expect(within(daily).getByRole('row', { name: /2026-12-27.*5/ })).toBeInTheDocument();
    expect(within(weekly).getByRole('row', { name: /2026-12-21.*7/ })).toBeInTheDocument();
  });

  test('shows an empty state when the range has no data', async () => {
    mockGetClaimCounts.mockResolvedValue(buildCounts({ daily: [], weekly: [] }));

    render(<AdminGachaClaims />);

    expect(await screen.findByText(/no claims in this range/i)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('shows a permission error on 403', async () => {
    // apiRequest surfaces a non-OK response as an Error carrying the server's message.
    mockGetClaimCounts.mockRejectedValue(new Error('Admin access required'));

    render(<AdminGachaClaims />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/admin access required/i);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('shows the server message when the request fails', async () => {
    mockGetClaimCounts.mockRejectedValue(new Error('Range spans 120 days; the maximum is 92'));

    render(<AdminGachaClaims />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/maximum is 92/i);
  });

  test('changing the range refetches with the new dates', async () => {
    render(<AdminGachaClaims />);
    await screen.findByRole('table', { name: /daily distinct claimers/i });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-20' } });

    await waitFor(() =>
      expect(mockGetClaimCounts).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-20' })
    );
    await screen.findByRole('table', { name: /daily distinct claimers/i });
  });

  test('does not fetch while a date is cleared', async () => {
    render(<AdminGachaClaims />);
    await screen.findByRole('table', { name: /daily distinct claimers/i });
    mockGetClaimCounts.mockClear();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } });

    expect(mockGetClaimCounts).not.toHaveBeenCalled();
  });
});
