import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MapPin,
  Droplets,
  Sprout,
  TrendingUp,
  Bot,
  BarChart3,
  Settings,
  Shield,
  X,
  ExternalLink,
} from 'lucide-react';
import { NavRoute, FarmRecord } from '../../types/farm';
import { FarmGenLogo } from './FarmGenLogo';
import { useLanguage } from '../../context/LanguageContext';
import { getFarm } from '../../services/farmService';

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  activeFarm?: FarmRecord | null;
  farmerName?: string;
  farmerId?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  isMobileOpen,
  onCloseMobile,
  activeFarm: propFarm,
  farmerName = 'Murugan',
  farmerId = 'FARM001',
}) => {
  const { t } = useLanguage();
  const [farmState, setFarmState] = useState<any>(propFarm || null);

  const farmerInitials = farmerName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'FM';

  // Keep synced with Python FarmState
  useEffect(() => {
    if (propFarm) {
      setFarmState(propFarm);
      return;
    }
    getFarm().then((f) => {
      if (f) setFarmState(f);
    });
  }, [propFarm]);

  const navItems = [
    {
      id: 'dashboard',
      label: t('dashboard'),
      route: '/dashboard' as NavRoute,
      icon: LayoutDashboard,
      emoji: '🏠',
    },
    {
      id: 'my-farm',
      label: t('myFarm'),
      route: '/my-farm' as NavRoute,
      icon: MapPin,
      emoji: '🗺️',
    },
    {
      id: 'irrigation',
      label: t('irrigation'),
      route: '/irrigation' as NavRoute,
      icon: Droplets,
      emoji: '💧',
    },
    {
      id: 'fertilizer',
      label: t('fertilizer'),
      route: '/fertilizer' as NavRoute,
      icon: Sprout,
      emoji: '🌱',
    },
    {
      id: 'market',
      label: t('market'),
      route: '/market' as NavRoute,
      icon: TrendingUp,
      emoji: '📈',
    },
    {
      id: 'ai-advisor',
      label: t('aiAdvisor'),
      route: '/ai-advisor' as NavRoute,
      icon: Bot,
      emoji: '🤖',
      isAi: true,
    },
    {
      id: 'analytics',
      label: t('analytics'),
      route: '/analytics' as NavRoute,
      icon: BarChart3,
      emoji: '📊',
    },
  ];

  const handleNav = (route: NavRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const farmName = farmState?.name || farmState?.farm_name || 'Green Valley Farm';
  const farmArea = farmState?.areaAcres || farmState?.area_acres || 4.21;
  const farmCrop = farmState?.crop || farmState?.crop_name || 'Tomato';
  const cropStatus = (farmState?.crop_status || 'PLANTED').toUpperCase();

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          id="sidebar-backdrop"
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Panel */}
      <aside
        id="app-sidebar"
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Header & Brand */}
        <div>
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleNav('/dashboard')}
              className="flex items-center gap-3 text-left group"
            >
              <FarmGenLogo size={38} id="sidebar-farmgen-logo" />
              <div>
                <span className="font-bold text-xl text-slate-900 tracking-tight block">
                  FarmGen
                </span>
                <span className="text-[11px] font-medium text-emerald-700 block">
                  Smart Farming Decisions
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Clean Nav Links */}
          <nav className="p-3.5 space-y-1">
            {navItems.map((item) => {
              const isActive = currentRoute === item.route;
              const Icon = item.icon;

              return (
                <button
                  key={item.route}
                  id={`nav-item-${item.id}`}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-600/30'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-base leading-none">{item.emoji}</span>
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.isAi && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-700 text-emerald-100'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      AI
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: Divider, Settings & Active Farm Card */}
        <div className="p-3.5 border-t border-slate-100 space-y-3">
          {/* Settings */}
          <button
            id="nav-item-settings"
            type="button"
            onClick={() => handleNav('/settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition ${
              currentRoute === '/settings'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="text-base leading-none">⚙️</span>
            <Settings
              className={`w-4 h-4 ${
                currentRoute === '/settings' ? 'text-white' : 'text-slate-500'
              }`}
            />
            <span>{t('settings')}</span>
          </button>

          {/* Compact Active Farm Card Loaded from Python FarmState */}
          <div
            id="sidebar-active-farm-card"
            onClick={() => handleNav('/my-farm')}
            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-left hover:border-emerald-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
              <span className="font-semibold text-slate-600 uppercase tracking-wider text-[10px]">
                {t('activeFarm')}
              </span>
              <span className="text-emerald-700 font-bold">
                {farmArea} {t('acres')}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 truncate group-hover:text-emerald-700 transition">
              {farmName}
            </p>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium truncate">
                {farmCrop}
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                  cropStatus === 'PLANTED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : cropStatus === 'HARVESTED'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {cropStatus}
              </span>
            </div>
          </div>

          {/* Farmer Profile Card */}
          <div
            id="sidebar-farmer-profile-card"
            onClick={() => handleNav('/settings')}
            className="p-3 rounded-2xl bg-white border border-slate-200/80 text-left hover:border-emerald-300 transition cursor-pointer flex items-center gap-2.5 group"
          >
            <div className="w-8 h-8 rounded-full bg-emerald-700 text-white font-bold flex items-center justify-center text-xs shadow-2xs shrink-0">
              {farmerInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 truncate group-hover:text-emerald-700 transition">
                {farmerName}
              </p>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Farmer • <span className="font-mono text-emerald-700 font-semibold">{farmerId}</span>
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
