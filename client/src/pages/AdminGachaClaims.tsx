import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useRequireAuth } from '../hooks/useRequireAuth';
import { gachaApi, GachaClaimCounts } from '../services/api';

const DEFAULT_RANGE_DAYS = 56; // 8 weeks; the server allows up to 92 days.

// Day keys are calendar dates with no time zone, so they are built from the local calendar date.
function toDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function getDefaultRange(): { from: string; to: string } {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DEFAULT_RANGE_DAYS - 1));
  return { from: toDayKey(start), to: toDayKey(today) };
}

// Weeks start at midnight UTC, so the date part of the ISO timestamp is the week's start date.
function formatWeekStart(weekStart: string): string {
  return weekStart.slice(0, 10);
}

const ErrorMessage: React.FC<{ message: string }> = ({ message }) => (
  <p role="alert" className="text-red-600 text-center py-4">{message}</p>
);

interface ClaimTableProps {
  caption: string;
  periodHeading: string;
  rows: Array<{ period: string; claimers: number }>;
}

const ClaimTable: React.FC<ClaimTableProps> = ({ caption, periodHeading, rows }) => (
  <table aria-label={caption} className="min-w-full divide-y divide-gray-200">
    <caption className="text-left text-lg font-semibold text-gray-900 mb-2">{caption}</caption>
    <thead>
      <tr>
        <th scope="col" className="text-left text-sm font-medium text-gray-500 py-2">{periodHeading}</th>
        <th scope="col" className="text-right text-sm font-medium text-gray-500 py-2">Distinct claimers</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-gray-100">
      {rows.map((row) => (
        <tr key={row.period}>
          <td className="py-2 text-gray-900">{row.period}</td>
          <td className="py-2 text-right font-medium text-gray-900">{row.claimers}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const AdminGachaClaims: React.FC = () => {
  useRequireAuth();
  const { user } = useAuth();
  const isAdmin = Boolean(user?.isAdmin);

  const [range, setRange] = useState(getDefaultRange);
  const [counts, setCounts] = useState<GachaClaimCounts | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { from, to } = range;
  const hasCompleteRange = from !== '' && to !== '';

  useEffect(() => {
    if (!isAdmin || !hasCompleteRange) {
      return;
    }

    let cancelled = false;
    const loadCounts = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await gachaApi.getClaimCounts({ from, to });
        if (!cancelled) {
          setCounts(response.data);
        }
      } catch (err: any) {
        if (!cancelled) {
          setCounts(null);
          setError(err.message || 'Failed to load claim counts');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCounts();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, hasCompleteRange, from, to]);

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  const hasClaimRows = counts !== null && (counts.daily.length > 0 || counts.weekly.length > 0);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-gray-900">Gacha Claims</h1>

      <div className="card">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="claims-from" className="block text-sm font-medium text-gray-700 mb-1">
              From
            </label>
            <input
              id="claims-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setRange((current) => ({ ...current, from: e.target.value }))}
              className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label htmlFor="claims-to" className="block text-sm font-medium text-gray-700 mb-1">
              To
            </label>
            <input
              id="claims-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setRange((current) => ({ ...current, to: e.target.value }))}
              className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
        <p className="text-sm text-gray-500 mt-3">
          Distinct members who claimed the free pull, counted per club day and per week (weeks start
          Monday). A week cut by the range edge is a partial count.
        </p>
      </div>

      {!hasCompleteRange ? (
        <p className="text-gray-500 text-center py-4">Choose a start and end date</p>
      ) : loading ? (
        <p className="text-gray-500 text-center py-4">Loading claim counts...</p>
      ) : error ? (
        <ErrorMessage message={error} />
      ) : counts && !hasClaimRows ? (
        <p className="text-gray-500 text-center py-4">No claims in this range</p>
      ) : counts ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="card">
            <ClaimTable
              caption="Daily distinct claimers"
              periodHeading="Day"
              rows={counts.daily.map(({ day, claimers }) => ({ period: day, claimers }))}
            />
          </div>
          <div className="card">
            <ClaimTable
              caption="Weekly distinct claimers"
              periodHeading="Week starting"
              rows={counts.weekly.map(({ weekStart, claimers }) => ({
                period: formatWeekStart(weekStart),
                claimers,
              }))}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AdminGachaClaims;
