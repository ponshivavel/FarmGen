import React, { useState, useEffect } from 'react';
import { LanguageProvider } from './context/LanguageContext';
import { Sidebar } from './components/common/Sidebar';
import { Header } from './components/common/Header';
import { DashboardPage } from './components/pages/DashboardPage';
import { MyFarmPage } from './components/pages/MyFarmPage';
import { IrrigationPage } from './components/pages/IrrigationPage';
import { FertilizerRecommendationPage } from './components/pages/FertilizerRecommendationPage';
import { MarketPage } from './components/pages/MarketPage';
import { AiAdvisorPage } from './components/pages/AiAdvisorPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { PlaceholderPage } from './components/pages/PlaceholderPage';
import { NavRoute, FarmRecord, FarmerProfile } from './types/farm';
import { SAMPLE_FARM_RECORD } from './config/constants';
import { getFarm } from './services/farmService';
import { fetchFarmerProfile, DEFAULT_FARMER } from './services/farmerService';

export default function App() {
  const [currentRoute, setCurrentRoute] = useState<NavRoute>('/dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeFarm, setActiveFarm] = useState<FarmRecord>(SAMPLE_FARM_RECORD);
  const [farmer, setFarmer] = useState<FarmerProfile>(DEFAULT_FARMER);
  const [dataSources, setDataSources] = useState<any>(null);

  useEffect(() => {
    getFarm().then((f) => {
      if (f) setActiveFarm(f);
    });
    fetchFarmerProfile().then((p) => {
      if (p) setFarmer(p);
    });
  }, []);

  const getRouteTitle = (route: NavRoute): string => {
    switch (route) {
      case '/dashboard':
        return 'FarmGen';
      case '/my-farm':
        return 'My Farm';
      case '/irrigation':
        return 'Irrigation Management';
      case '/fertilizer':
      case '/crop-recommendation':
        return 'Fertilizer Recommendation';
      case '/market':
        return 'Market Intelligence';
      case '/ai-advisor':
        return 'AI Farm Advisor';
      case '/analytics':
        return 'Farm Analytics';
      case '/settings':
        return 'Settings';
      default:
        return 'FarmGen';
    }
  };

  const handleNavigate = (route: string) => {
    setCurrentRoute(route as NavRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <LanguageProvider>
      <div id="farmgen-app-root" className="min-h-screen bg-[#F8FAF8] text-slate-800 flex flex-col font-sans">
        {/* Sidebar Navigation */}
        <Sidebar
          currentRoute={currentRoute}
          onNavigate={handleNavigate}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          activeFarm={activeFarm}
          farmerName={farmer.farmer_name}
          farmerId={farmer.farmer_id}
        />

        {/* Main Content Area (Offset for Desktop Sidebar 72 = 18rem) */}
        <div className="lg:pl-72 flex flex-col flex-1 min-w-0">
          {/* Top Header */}
          <Header
            currentRouteTitle={getRouteTitle(currentRoute)}
            onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            isMobileMenuOpen={isMobileMenuOpen}
            onNavigate={handleNavigate}
            farmName={activeFarm.name}
            farmLocation={activeFarm.location || activeFarm.locationName || 'Karur, Tamil Nadu'}
            farmerName={farmer.farmer_name}
            farmerId={farmer.farmer_id}
          />

          {/* Page Content Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            {currentRoute === '/dashboard' ? (
              <DashboardPage
                onNavigate={handleNavigate}
                onDataSourcesLoaded={setDataSources}
              />
            ) : currentRoute === '/my-farm' ? (
              <MyFarmPage onNavigate={handleNavigate} />
            ) : currentRoute === '/irrigation' ? (
              <IrrigationPage onNavigate={handleNavigate} />
            ) : currentRoute === '/fertilizer' || currentRoute === '/crop-recommendation' ? (
              <FertilizerRecommendationPage currentFarm={activeFarm} />
            ) : currentRoute === '/market' ? (
              <MarketPage currentFarm={activeFarm} onNavigate={handleNavigate} />
            ) : currentRoute === '/ai-advisor' ? (
              <AiAdvisorPage currentFarm={activeFarm} onNavigate={handleNavigate} />
            ) : currentRoute === '/settings' ? (
              <SettingsPage
                onNavigate={handleNavigate}
                onFarmUpdated={(updated) => setActiveFarm(updated)}
                onFarmerUpdated={(updatedFarmer) => setFarmer(updatedFarmer)}
              />
            ) : (
              <PlaceholderPage
                route={currentRoute}
                onBackToDashboard={() => handleNavigate('/dashboard')}
              />
            )}
          </main>
        </div>
      </div>
    </LanguageProvider>
  );
}
