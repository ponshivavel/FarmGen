import React from 'react';
import { Satellite, CloudSun, TrendingUp, Map, History, Activity } from 'lucide-react';
import { RecentActivityItem } from '../../types/farm';

interface RecentActivityProps {
  activities: RecentActivityItem[];
}

export const RecentActivity: React.FC<RecentActivityProps> = ({ activities }) => {
  const getActivityIcon = (type: RecentActivityItem['type']) => {
    switch (type) {
      case 'satellite':
        return {
          icon: <Satellite className="w-4 h-4 text-emerald-700" />,
          bg: 'bg-emerald-50 border-emerald-200',
        };
      case 'weather':
        return {
          icon: <CloudSun className="w-4 h-4 text-amber-700" />,
          bg: 'bg-amber-50 border-amber-200',
        };
      case 'market':
        return {
          icon: <TrendingUp className="w-4 h-4 text-blue-700" />,
          bg: 'bg-blue-50 border-blue-200',
        };
      case 'farm':
        return {
          icon: <Map className="w-4 h-4 text-purple-700" />,
          bg: 'bg-purple-50 border-purple-200',
        };
      default:
        return {
          icon: <History className="w-4 h-4 text-slate-700" />,
          bg: 'bg-slate-50 border-slate-200',
        };
    }
  };

  return (
    <section
      id="recent-activity-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs"
    >
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-600 shrink-0" />
          <h3 className="text-lg font-bold text-slate-900 tracking-tight">Recent Activity</h3>
        </div>
        <span className="text-xs text-slate-400 font-medium">Auto-synced</span>
      </div>

      <div className="mt-4 divide-y divide-slate-100">
        {activities.map((item) => {
          const style = getActivityIcon(item.type);
          return (
            <div key={item.id} className="py-3 flex items-start justify-between gap-3 first:pt-0 last:pb-0">
              <div className="flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 mt-0.5 ${style.bg}`}
                >
                  {style.icon}
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                  {item.description && (
                    <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>

              <span className="text-xs font-medium text-slate-400 shrink-0 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200/60">
                {item.date}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
