import React, { useState, useEffect } from 'react';
import { Sprout } from 'lucide-react';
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
import { AdminDashboardPage } from './components/pages/AdminDashboardPage';
import { BuyerDashboardPage } from './components/pages/BuyerDashboardPage';
import { LoginPage } from './components/pages/LoginPage';
import { RegisterPage } from './components/pages/RegisterPage';
import { PlaceholderPage } from './components/pages/PlaceholderPage';
import { NavRoute, FarmRecord, FarmerProfile } from './types/farm';
import { SAMPLE_FARM_RECORD } from './config/constants';
import { getFarm } from './services/farmService';
import { fetchFarmerProfile, DEFAULT_FARMER } from './services/farmerService';
import { verifyCurrentSession, logout } from './services/authService';
import { signOutFirebase } from './services/firebaseAuthService';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<'FARMER' | 'ADMIN' | 'BUYER' | null>(null);
  const [buyerUser, setBuyerUser] = useState<any>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [authView, setAuthView] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [registerInitialRole, setRegisterInitialRole] = useState<'FARMER' | 'BUYER'>('FARMER');

  const [currentRoute, setCurrentRoute] = useState<NavRoute>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      return '/admin';
    }
    return '/dashboard';
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeFarm, setActiveFarm] = useState<FarmRecord>(SAMPLE_FARM_RECORD);
  const [farmer, setFarmer] = useState<FarmerProfile>(DEFAULT_FARMER);
  const [dataSources, setDataSources] = useState<any>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'profile' | 'farm' | 'crop' | 'system' | 'danger'>('profile');
  const [isNewUserSetup, setIsNewUserSetup] = useState<boolean>(false);

  useEffect(() => {
    // 1. Verify existing session
    verifyCurrentSession().then((session) => {
      if (session.authenticated) {
        setIsAuthenticated(true);
        setUserRole(session.role || 'FARMER');
        if (session.role === 'ADMIN') {
          if (window.location.pathname === '/admin') {
            setCurrentRoute('/admin');
          }
        } else {
          // Normal farmer cannot stay on /admin
          if (window.location.pathname === '/admin') {
            setCurrentRoute('/dashboard');
          }
        }
      } else {
        setIsAuthenticated(false);
        setUserRole(null);
      }
      setIsCheckingAuth(false);
    });

    // 2. Fetch farm and profile
    getFarm().then((f) => {
      if (f) setActiveFarm(f);
    });
    fetchFarmerProfile().then((p) => {
      if (p) setFarmer(p);
    });

    const handlePopState = () => {
      if (window.location.pathname === '/admin') {
        setCurrentRoute('/admin');
      } else {
        setCurrentRoute('/dashboard');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLoginSuccess = (
    role: 'FARMER' | 'ADMIN' | 'BUYER',
    userData?: any,
    isNewUser?: boolean
  ) => {
    setIsAuthenticated(true);
    setUserRole(role);
    if (role === 'BUYER') {
      setBuyerUser(userData);
      setCurrentRoute('/dashboard');
    } else if (role === 'ADMIN') {
      handleNavigate('/admin');
    } else {
      if (userData) {
        setFarmer((prev) => ({ ...prev, ...userData }));
      }
      const farmerId = userData?.farmer_id || farmer?.farmer_id || 'FARM001';
      const hasCompletedLandmarks =
        localStorage.getItem(`farmgen_landmarks_completed_${farmerId}`) === 'true';

      // Next step for new user: must create farm land marks!
      // Instead of instantly showing dashboard, show the settings page (Farm tab)
      const requiresLandmarkSetup = Boolean(
        isNewUser ||
        userData?.isNewUser ||
        (!hasCompletedLandmarks && farmerId !== 'FARM001') ||
        (!hasCompletedLandmarks && (!activeFarm?.boundaryPolygon || activeFarm.boundaryPolygon.length < 3))
      );

      if (requiresLandmarkSetup) {
        setIsNewUserSetup(true);
        setSettingsInitialTab('farm');
        handleNavigate('/settings');
      } else {
        setIsNewUserSetup(false);
        handleNavigate('/dashboard');
      }
    }
  };

  const handleLogout = async () => {
    await logout();
    await signOutFirebase();
    setIsAuthenticated(false);
    setUserRole(null);
    setBuyerUser(null);
    setIsNewUserSetup(false);
    setSettingsInitialTab('profile');
    setCurrentRoute('/dashboard');
  };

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
      case '/admin':
        return 'Admin Dashboard';
      default:
        return 'FarmGen';
    }
  };

  const handleNavigate = (route: string) => {
    // Role protection: block normal farmer from /admin
    if (route === '/admin' && userRole !== 'ADMIN') {
      route = '/dashboard';
    }
    setCurrentRoute(route as NavRoute);
    if (typeof window !== 'undefined' && window.location.pathname !== route) {
      window.history.pushState(null, '', route);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 1. Initial auth verification splash
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center p-4 text-slate-800">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-md animate-pulse">
            <Sprout className="w-6 h-6 text-white" />
          </div>
          <span className="text-xs font-semibold tracking-wide text-slate-600">
            Initializing FarmGen...
          </span>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated state: display LoginPage or RegisterPage
  if (!isAuthenticated) {
    if (authView === 'REGISTER') {
      return (
        <RegisterPage
          onRegisterSuccess={handleLoginSuccess}
          onNavigateToLogin={() => setAuthView('LOGIN')}
          initialRole={registerInitialRole}
        />
      );
    }
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onNavigateToRegister={(role?: 'FARMER' | 'BUYER') => {
          if (role) setRegisterInitialRole(role);
          setAuthView('REGISTER');
        }}
      />
    );
  }

  // 3. Admin user: isolated private Admin Dashboard
  if (userRole === 'ADMIN') {
    return (
      <div id="farmgen-admin-root" className="min-h-screen bg-[#F8FAF8] text-slate-800 p-4 sm:p-6 lg:p-8 font-sans">
        <AdminDashboardPage onNavigate={handleNavigate} onLogout={handleLogout} />
      </div>
    );
  }

  // 4. Buyer user: dedicated Commercial Buyer Marketplace portal
  if (userRole === 'BUYER') {
    return <BuyerDashboardPage onLogout={handleLogout} buyerUser={buyerUser} />;
  }

  // 5. Farmer user: authentic FarmGen UI
  return (
    <LanguageProvider>
      <div id="farmgen-app-root" className="min-h-screen bg-[#F8FAF8] text-slate-800 flex flex-col font-sans selection:bg-emerald-500/20 selection:text-emerald-900">
        {/* Sidebar Navigation (No admin controls) */}
        <Sidebar
          currentRoute={currentRoute === '/admin' ? '/dashboard' : currentRoute}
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
            currentRouteTitle={getRouteTitle(currentRoute === '/admin' ? '/dashboard' : currentRoute)}
            onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            isMobileMenuOpen={isMobileMenuOpen}
            onNavigate={handleNavigate}
            farmName={activeFarm.name}
            farmLocation={activeFarm.location || activeFarm.locationName || 'Karur, Tamil Nadu'}
            farmerName={farmer.farmer_name}
            farmerId={farmer.farmer_id}
            onLogout={handleLogout}
          />

          {/* Page Content Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            {currentRoute === '/dashboard' || currentRoute === '/admin' ? (
              <DashboardPage
                onNavigate={handleNavigate}
                onDataSourcesLoaded={setDataSources}
                farmer={farmer}
              />
            ) : currentRoute === '/my-farm' ? (
              <MyFarmPage
                onNavigate={handleNavigate}
                onFarmUpdated={(updated) => setActiveFarm(updated)}
              />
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
                initialTab={settingsInitialTab}
                isNewUserSetup={isNewUserSetup}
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
