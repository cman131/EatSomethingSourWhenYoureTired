import React from "react";

interface PullConfirmDialogProps {
  cost: number;
  pointsBalance: number;
  isPulling: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const PullConfirmDialog: React.FC<PullConfirmDialogProps> = ({
  cost,
  pointsBalance,
  isPulling,
  onConfirm,
  onCancel,
}) => (
  <div
    data-testid="pull-confirm-backdrop"
    className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
    onClick={isPulling ? undefined : onCancel}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pull-confirm-title"
      className="bg-white rounded-lg shadow-xl max-w-sm w-full p-6"
      onClick={(e) => e.stopPropagation()}
    >
      <h2
        id="pull-confirm-title"
        className="text-lg font-bold text-gray-900 mb-1"
      >
        Spend points on a pull?
      </h2>
      <p className="text-xs text-gray-500 mb-4">
        The item is chosen at random and points are not refunded.
      </p>

      <div className="mb-6 space-y-1 text-sm text-gray-700">
        <p>
          Cost:{" "}
          <span data-testid="pull-cost" className="font-semibold">
            {cost}
          </span>{" "}
          points
        </p>
        <p>
          Current balance:{" "}
          <span data-testid="pull-balance" className="font-semibold">
            {pointsBalance}
          </span>{" "}
          points
        </p>
        <p>
          Balance after pull:{" "}
          <span data-testid="pull-balance-after" className="font-semibold">
            {pointsBalance - cost}
          </span>{" "}
          points
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <button
          onClick={onCancel}
          disabled={isPulling}
          className="px-3 py-1.5 text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={isPulling}
          className="px-3 py-1.5 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-md transition-colors"
        >
          {isPulling ? "Pulling…" : "Confirm pull"}
        </button>
      </div>
    </div>
  </div>
);

export default PullConfirmDialog;
