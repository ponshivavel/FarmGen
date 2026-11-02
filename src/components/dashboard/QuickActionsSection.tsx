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
      subtitle: 'Watering schedule & pump runtime',
      icon: Droplets,
      route: '/irrigation',
      iconBg: 'bg-sky-50 text-sky-700 border border-sky-100',
      hoverBorder: 'hover:border-sky-300',
    },
    {
      id: 'fertilizer',
      title: t('fertilizerRecAction'),
      subtitle: 'Fertilizer doses & timing',
      icon: Sprout,
      route: '/fertilizer',
      iconBg: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
      hoverBorder: 'hover:border-emerald-300',
    },
    {
      id: 'market',
      title: t('marketPriceAction'),
      subtitle: "Today's wholesale crop prices",
      icon: TrendingUp,
      route: '/market',
      iconBg: 'bg-amber-50 text-amber-700 border border-amber-100',
      hoverBorder: 'hover:border-amber-300',
    },
    {
      id: 'ai',
      title: t('askAiAction'),
      subtitle: 'Ask questions about your farm',
      icon: Bot,
      route: '/ai-advisor',
      iconBg: 'bg-purple-50 text-purple-700 border border-purple-100',
      hoverBorder: 'hover:border-purple-300',
    },
  ];

  return (
    <div
      id="quick-actions-section"
      className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}
    >
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.id}
            type="button"
            onClick={() => onNavigate && onNavigate(action.route)}
            className={`p-4 rounded-2xl text-left flex flex-col justify-between group transition-all duration-150 bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs ${action.hoverBorder} hover:-translate-y-0.5`}
          >
            <div className="flex items-center justify-between w-full mb-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.iconBg}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="w-7 h-7 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-slate-900 group-hover:bg-slate-100 transition-all">
                <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </div>

            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900 block group-hover:text-emerald-700 transition">
                {action.title}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5 font-normal">
                {action.subtitle}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
