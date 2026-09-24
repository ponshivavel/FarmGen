import React from 'react';
import { Droplets, Sprout, TrendingUp, Bot, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface QuickActionsSectionProps {
  onNavigate?: (route: string) => void;
  className?: string;
}

export const QuickActionsSection: React.FC<QuickActionsSectionProps> = ({
  onNavigate,
  className = '',
}) => {
  const { t } = useLanguage();

  const actions = [
    {
      id: 'irrigation',
      title: t('checkIrrigation'),
      icon: Droplets,
      route: '/irrigation',
      color: 'bg-sky-50 text-sky-700 border-sky-200/80 hover:bg-sky-100/80',
      iconBg: 'bg-sky-100 text-sky-700',
    },
    {
      id: 'fertilizer',
      title: t('fertilizerRecAction'),
      icon: Sprout,
      route: '/fertilizer',
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/80',
      iconBg: 'bg-emerald-100 text-emerald-700',
    },
    {
      id: 'market',
      title: t('marketPriceAction'),
      icon: TrendingUp,
      route: '/market',
      color: 'bg-amber-50 text-amber-800 border-amber-200/80 hover:bg-amber-100/80',
      iconBg: 'bg-amber-100 text-amber-700',
    },
    {
      id: 'ai',
      title: t('askAiAction'),
      icon: Bot,
      route: '/ai-advisor',
      color: 'bg-purple-50 text-purple-700 border-purple-200/80 hover:bg-purple-100/80',
      iconBg: 'bg-purple-100 text-purple-700',
    },
  ];

  return (
    <div
      id="quick-actions-section"
      className={`grid grid-cols-2 lg:grid-cols-4 gap-3 ${className}`}
    >
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.id}
            type="button"
            onClick={() => onNavigate && onNavigate(action.route)}
            className={`p-3.5 rounded-2xl border text-left flex items-center justify-between group transition duration-150 shadow-2xs ${action.color}`}
          >
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl ${action.iconBg}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-semibold tracking-tight">
                {action.title}
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
