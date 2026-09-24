import React from 'react';
import { Database, Radio, Activity, AlertCircle } from 'lucide-react';

export interface DemoBadgeProps {
  className?: string;
  status?: 'REAL_DATA' | 'DEMO_DATA' | 'UNAVAILABLE' | 'HYBRID' | string;
  text?: string;
  details?: string;
}

export const DemoBadge: React.FC<DemoBadgeProps> = ({
  className = '',
  status = 'DEMO_DATA',
  text,
  details,
}) => {
  const isReal = status === 'REAL_DATA';
  const isHybrid = status === 'HYBRID';
  const isUnavailable = status === 'UNAVAILABLE';

  let colorClasses = 'bg-amber-50 text-amber-800 border-amber-200/80';
  let defaultText = 'Demo Mode';
  let defaultDetails = '• Mock Data Active';
  let IconComponent = Database;

  if (isReal) {
    colorClasses = 'bg-emerald-50 text-emerald-800 border-emerald-300/80';
    defaultText = 'Live Mode';
    defaultDetails = '• Real Data Active';
    IconComponent = Radio;
  } else if (isHybrid) {
    colorClasses = 'bg-sky-50 text-sky-800 border-sky-300/80';
    defaultText = 'Hybrid Data';
    defaultDetails = '• Mixed Sources';
    IconComponent = Activity;
  } else if (isUnavailable) {
    colorClasses = 'bg-slate-100 text-slate-700 border-slate-300/80';
    defaultText = 'Data Offline';
    defaultDetails = '• Unavailable';
    IconComponent = AlertCircle;
  }

  const labelText = text || defaultText;
  const detailText = details !== undefined ? details : defaultDetails;

  return (
    <div
      id="demo-mode-badge"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shadow-2xs transition-colors ${colorClasses} ${className}`}
      title={isReal ? 'Connected to live APIs (Sentinel-2, Open-Meteo, APMC)' : 'Displaying data source status'}
    >
      <IconComponent className="w-3.5 h-3.5 shrink-0" />
      <span className="font-semibold tracking-tight">{labelText}</span>
      {detailText && (
        <span className="hidden sm:inline opacity-80 text-[11px]">{detailText}</span>
      )}
    </div>
  );
};

