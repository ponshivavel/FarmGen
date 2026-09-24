import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
  minHeight?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading data...',
  minHeight = 'min-h-[140px]',
}) => {
  return (
    <div
      id="loading-state-container"
      className={`w-full ${minHeight} flex flex-col items-center justify-center gap-2 p-6 rounded-xl bg-white/60 border border-slate-200/60`}
    >
      <Loader2 className="w-6 h-6 text-emerald-600 animate-spin" />
      <p className="text-xs font-medium text-slate-500">{message}</p>
    </div>
  );
};
