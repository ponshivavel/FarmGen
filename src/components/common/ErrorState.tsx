import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
  minHeight?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  message = 'Unable to load this information.',
  onRetry,
  minHeight = 'min-h-[140px]',
}) => {
  return (
    <div
      id="error-state-container"
      className={`w-full ${minHeight} flex flex-col items-center justify-center gap-2 p-6 rounded-xl bg-rose-50/50 border border-rose-200/60 text-center`}
    >
      <AlertCircle className="w-6 h-6 text-rose-500" />
      <p className="text-sm font-medium text-slate-700">{message}</p>
      <p className="text-xs text-slate-500 max-w-xs">
        Check connection or switch to Demo Mode.
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition shadow-2xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
};
