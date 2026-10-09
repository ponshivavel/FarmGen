import React, { useState } from 'react';
import { Bell, Settings, Menu, X, CheckCircle, Info, Globe, LogOut } from 'lucide-react';
import { APP_CONFIG } from '../../config/constants';
import { FarmGenLogo } from './FarmGenLogo';
import { useLanguage } from '../../context/LanguageContext';

interface HeaderProps {
  currentRouteTitle: string;
  onOpenMobileMenu: () => void;
  isMobileMenuOpen: boolean;
  onNavigate: (route: string) => void;
  farmName?: string;
  farmLocation?: string;
  farmerName?: string;
  farmerId?: string;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRouteTitle,
  onOpenMobileMenu,
  isMobileMenuOpen,
  onNavigate,
  farmName = 'Green Valley Farm',
  farmLocation = 'Karur, Tamil Nadu',
  farmerName = 'Murugan',
  farmerId = 'FARM001',
  onLogout,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const [showNotifications, setShowNotifications] = useState(false);

  const farmerInitials = farmerName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'FM';

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'ta' : 'en');
  };

  const notifications = [
    {
      id: 'n1',
      title: 'Rain Expected Tomorrow',
      desc: 'Moderate rain expected. Delay chemical spraying.',
      time: '1 hour ago',
    },
    {
      id: 'n2',
      title: 'Zone Z01 Inspection Needed',
      desc: 'Canopy NDWI indicates low hydration in Zone Z01.',
      time: '3 hours ago',
    },
    {
      id: 'n3',
      title: 'Tomato Mandi Price Update',
      desc: 'Karur wholesale price steady at ₹2,850/qtl.',
      time: 'Yesterday',
    },
  ];

  return (
    <header
      id="top-header"
      className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 py-3.5"
    >
      <div className="flex items-center justify-between gap-4">
        {/* Left Section: Mobile Menu & Page/Brand Title */}
        <div className="flex items-center gap-3">
          <button
            id="mobile-menu-toggle-btn"
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition focus:outline-hidden"
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              id="header-brand-logo-btn"
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="flex items-center focus:outline-hidden rounded-xl p-0.5 hover:opacity-90 transition"
              title="FarmGen"
            >
              <FarmGenLogo size={34} id="header-farmgen-logo" />
            </button>

            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                {currentRouteTitle === 'FarmGen' || currentRouteTitle === 'Farm Dashboard'
                  ? 'FarmGen'
                  : currentRouteTitle}
              </h1>
            </div>
          </div>
        </div>

        {/* Right Section: Language Switcher, Notifications, Settings, Farmer Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Toggle Button */}
          <button
            type="button"
            onClick={toggleLanguage}
            id="language-toggle-btn"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 transition text-xs font-semibold"
            title="Toggle Language / மொழி மாற்றுக"
          >
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              id="notification-bell-btn"
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition focus:outline-hidden"
              aria-label="View notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"></span>
            </button>

            {showNotifications && (
              <div
                id="notifications-popover"
                className="absolute right-0 mt-2 w-80 sm:w-88 rounded-3xl bg-white shadow-xl border border-slate-200 p-4 z-50 text-left animate-in fade-in duration-150"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {t('notifications')}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      2 New
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    Close
                  </button>
                </div>

                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto mt-2">
                  {notifications.map((item) => (
                    <div key={item.id} className="py-2.5 px-1 hover:bg-slate-50 rounded-xl transition">
                      <div className="flex items-start gap-2.5">
                        <div className="p-1.5 rounded-xl bg-emerald-50 text-emerald-700 mt-0.5 shrink-0">
                          <Info className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">{item.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                          <span className="text-[10px] text-slate-400 mt-1 block">{item.time}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 mt-2 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Mark all as read
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Settings Icon */}
          <button
            id="header-settings-btn"
            type="button"
            onClick={() => onNavigate('/settings')}
            className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition focus:outline-hidden"
            aria-label="Settings"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>

          {/* Farmer Profile Pill */}
          <button
            id="farmer-profile-badge"
            type="button"
            onClick={() => onNavigate('/settings')}
            className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-slate-200 text-left hover:opacity-90 transition focus:outline-hidden"
            title="Farmer Profile & Settings"
          >
            <div className="relative">
              <div className="w-9 h-9 rounded-full bg-emerald-700 text-white font-bold flex items-center justify-center text-sm shadow-2xs ring-2 ring-emerald-500/20">
                {farmerInitials}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
            </div>

            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-900 leading-tight">
                {farmerName}
              </div>
              <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <span>Farmer</span>
                <span className="text-slate-300">•</span>
                <span className="text-emerald-700 font-semibold">{farmerId}</span>
              </div>
            </div>
          </button>

          {onLogout && (
            <button
              id="header-logout-btn"
              type="button"
              onClick={onLogout}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition focus:outline-hidden"
              aria-label="Log Out"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
