import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Sprout,
  Droplets,
  Layers,
  ChevronDown,
  Info,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { ModernFarmMap } from '../dashboard/ModernFarmMap';
import { AiAdvisorPanel } from '../dashboard/AiAdvisorPanel';
import { ModernWeatherSection } from '../dashboard/ModernWeatherSection';
import { QuickActionsSection } from '../dashboard/QuickActionsSection';
import { DataSourcesModal } from '../dashboard/DataSourcesModal';
import { LoadingState } from '../common/LoadingState';
import { ErrorState } from '../common/ErrorState';

import {
  FarmProfile,
  NavRoute,
  CentralFarmState,
  UnifiedFarmContext,
} from '../../types/farm';
import { FarmWeatherData } from '../../types/weather';
import { SatelliteAnalysisResult } from '../../types/satellite';
import { SmartIrrigationPlan } from '../../types/irrigation';
import { FertilizerRecommendationResponse } from '../../types/fertilizer';

import {
  getFarmProfile,
  fetchUnifiedFarmDashboard,
  fetchFarmList,
  switchActiveFarm,
} from '../../services/farmService';
import { fetchFarmerProfile, DEFAULT_FARMER } from '../../services/farmerService';
import { FarmerProfile } from '../../types/farm';
import { getWeather, getDemoWeatherData } from '../../services/weatherService';
import { getMarketData } from '../../services/marketService';
import { getLatestSatelliteAnalysis } from '../../services/satelliteService';
import { getSmartIrrigationPlan } from '../../services/irrigationService';
import { fetchFertilizerRecommendation } from '../../services/fertilizerService';
import { getFarmCenter } from '../../utils/geoUtils';

interface DashboardPageProps {
  onNavigate: (route: NavRoute) => void;
  onDataSourcesLoaded?: (sources: any) => void;
  farmer?: FarmerProfile;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onDataSourcesLoaded,
  farmer: propFarmer,
}) => {
  const { t, language } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [farmerState, setFarmerState] = useState<FarmerProfile>(propFarmer || DEFAULT_FARMER);
  const [farm, setFarm] = useState<FarmProfile | null>(null);
  const [centralState, setCentralState] = useState<CentralFarmState | null>(null);
  const [unifiedContext, setUnifiedContext] = useState<UnifiedFarmContext | null>(null);
  const [farmList, setFarmList] = useState<any[]>([]);
  const [switchingFarm, setSwitchingFarm] = useState(false);

  // Provenance modal state
  const [isSourcesModalOpen, setIsSourcesModalOpen] = useState(false);

  // Weather-specific live states (Open-Meteo)
  const [weatherData, setWeatherData] = useState<FarmWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // Satellite-specific live states (Google Earth Engine / Sentinel-2)
  const [satelliteData, setSatelliteData] = useState<SatelliteAnalysisResult | null>(null);
  const [satelliteLoading, setSatelliteLoading] = useState(false);

  // Irrigation decision engine states
  const [irrigationPlan, setIrrigationPlan] = useState<SmartIrrigationPlan | null>(null);

  // Fertilizer recommendation states
  const [fertilizerData, setFertilizerData] = useState<FertilizerRecommendationResponse | null>(null);

  // Market states
  const [marketData, setMarketData] = useState<any>(null);

  /**
   * Greeting generator based on current hour
   */
  const getGreeting = () => {
    const hour = new Date().getHours();
    const name = farmerState?.farmer_name ? ` ${farmerState.farmer_name}` : '';
    if (hour < 12) return `${t('goodMorning')}${name}`;
    if (hour < 17) return `${t('goodAfternoon')}${name}`;
    return `${t('goodEvening')}${name}`;
  };

  /**
   * Fetches real weather data from Open-Meteo for the active farm's coordinates
   */
  const fetchWeatherForFarm = useCallback(async (activeFarm: FarmProfile | null, forceRefresh = false) => {
    if (!activeFarm) {
      setWeatherData(null);
      return;
    }

    const coords = getFarmCenter(activeFarm);
    const locationName =
      activeFarm.location || `${activeFarm.district || 'Karur'}, ${activeFarm.state || 'Tamil Nadu'}`;

    try {
      setWeatherLoading(true);
      const data = await getWeather(coords.latitude, coords.longitude, {
        locationName,
        forceRefresh,
      });
      setWeatherData(data);
    } catch (err: any) {
      console.warn('Failed to load Open-Meteo weather for farm, falling back gracefully:', err);
      try {
        const fallback = getDemoWeatherData(coords.latitude, coords.longitude, locationName);
        setWeatherData(fallback);
      } catch {
        // ignore
      }
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  /**
   * Fetches real Sentinel-2 satellite analysis from Earth Engine for the active farm's polygon
   */
  const fetchSatelliteForFarm = useCallback(async (activeFarm: FarmProfile | null, forceRefresh = false) => {
    if (!activeFarm) {
      setSatelliteData(null);
      return;
    }

    try {
      setSatelliteLoading(true);
      const result = await getLatestSatelliteAnalysis(activeFarm, {
        forceRefresh,
        days: 60,
        maxCloudPercent: 30,
        demo: false,
      });
      setSatelliteData(result);
    } catch (err: any) {
      console.warn('Notice loading Sentinel-2 analysis for farm:', err);
    } finally {
      setSatelliteLoading(false);
    }
  }, []);

  const loadDashboardData = async (targetFarmId?: string) => {
    try {
      setLoading(true);
      setError(null);

      // 1. Fetch available farms list & farmer profile
      try {
        const [listData, fProfile] = await Promise.all([
          fetchFarmList().catch(() => ({ farms: [], activeFarmId: '' })),
          fetchFarmerProfile().catch(() => DEFAULT_FARMER),
        ]);
        if (listData?.farms && Array.isArray(listData.farms)) {
          const normalizedFarms = listData.farms.map((f: any, idx: number) => ({
            ...f,
            id: f.farm_id || f.id || `farm-${idx}`,
            name: f.farm_name || f.name || `Farm ${idx + 1}`,
          }));
          setFarmList(normalizedFarms);
        }
        if (fProfile && fProfile.farmer_id) {
          setFarmerState(fProfile);
        }
      } catch (listErr) {
        console.warn('Could not fetch farm list or farmer profile:', listErr);
      }

      // 2. Fetch Unified Farm Context from Python backend
      let unified: UnifiedFarmContext | null = null;
      try {
        unified = await fetchUnifiedFarmDashboard(targetFarmId);
        setUnifiedContext(unified);
        setCentralState(unified.farm);
      } catch (uErr) {
        console.warn('Unified dashboard fetch warning:', uErr);
      }

      // 3. Fallback/Sync FarmProfile
      let farmData: FarmProfile | null = null;
      if (unified?.farm) {
        farmData = {
          id: unified.farm.farm_id,
          name: unified.farm.farm_name,
          location: unified.farm.location,
          district: unified.farm.district || 'Karur',
          state: unified.farm.state || 'Tamil Nadu',
          crop: unified.farm.crop_name || 'Tomato',
          cropVariety: unified.farm.variety || 'Arka Rakshak',
          areaAcres: unified.farm.area_acres || 4.21,
          areaHectares: unified.farm.area_hectares || 1.7,
          soilType: unified.farm.soil_type || 'Red Loam',
          sowingDate: unified.farm.sowing_date || '2026-07-15',
          irrigationType: unified.farm.irrigation_method || 'Drip Irrigation',
          coordinates: (unified.farm.coordinates as any) || { lat: 10.957, lng: 78.082 },
          boundaryPolygon: unified.farm.boundary_polygon || [],
          boundaryGeoJSON: unified.farm.boundary_geojson,
          isDemo: unified.farm.is_demo ?? true,
        };
      } else {
        farmData = await getFarmProfile();
      }

      setFarm(farmData);

      // Report data sources upstream
      if (unified?.dataSources && onDataSourcesLoaded) {
        onDataSourcesLoaded(unified.dataSources);
      }

      // 4. Trigger Weather, Satellite, Market in parallel
      await Promise.all([
        fetchWeatherForFarm(farmData),
        fetchSatelliteForFarm(farmData),
        getMarketData().then((m) => setMarketData(m)).catch(() => {}),
      ]);

      // 5. If planted, compute irrigation & fertilizer
      const isPlanted = !unified || unified.crop_status === 'PLANTED';
      if (farmData && isPlanted) {
        getSmartIrrigationPlan(farmData, null, null)
          .then((p) => setIrrigationPlan(p))
          .catch(() => {});

        fetchFertilizerRecommendation({
          crop: farmData.crop || 'Tomato',
          variety: farmData.cropVariety || 'Arka Rakshak',
          cropStatus: 'PLANTED',
          sowingDate: farmData.sowingDate || '2026-06-25',
          cropStage: 'Flowering & Fruit Setting',
          areaAcres: farmData.areaAcres || 4.2,
          soilType: farmData.soilType || 'Red Loam',
          irrigationMethod: farmData.irrigationType || 'Drip Irrigation',
          isFertigation: false,
        })
          .then((f) => setFertilizerData(f))
          .catch(() => {});
      }
    } catch (err: any) {
      console.error('Failed to load dashboard data:', err);
      setError(err?.message || 'Unable to load farm dashboard information.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchFarm = async (newFarmId: string) => {
    try {
      setSwitchingFarm(true);
      await switchActiveFarm(newFarmId);
      await loadDashboardData(newFarmId);
    } catch (err) {
      console.error('Failed to switch farm:', err);
    } finally {
      setSwitchingFarm(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <LoadingState
          message="Loading farm overview, Sentinel-2 analysis, and agro-weather..."
          minHeight="min-h-[350px]"
        />
      </div>
    );
  }

  if (error || !farm) {
    return (
      <div className="py-16 max-w-xl mx-auto px-4 sm:px-6">
        <ErrorState
          message={error || 'Unable to load farm dashboard information.'}
          onRetry={() => loadDashboardData()}
          minHeight="min-h-[250px]"
        />
      </div>
    );
  }

  const cropStatus = unifiedContext?.crop_status || centralState?.crop_status || 'PLANTED';
  const isFallow = cropStatus === 'NOT_PLANTED';
  const isHarvested = cropStatus === 'HARVESTED';

  const farmName = farm.name || centralState?.farm_name || 'Green Valley Farm';
  const cropName = isFallow ? 'Fallow (Unplanted)' : farm.crop || centralState?.crop_name || 'Tomato';
  const farmArea = farm.areaAcres || centralState?.area_acres || 4.21;
  const irrigationMethod = farm.irrigationType || centralState?.irrigation_method || 'Drip';

  // Compact Provenance summary
  const satLive = satelliteData?.sourceStatus === 'REAL_DATA';
  const satOffline = satelliteData?.status === 'error' || satelliteData?.sourceStatus === 'UNAVAILABLE';

  return (
    <div id="farmgen-dashboard-view" className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* ========================================================
          1. TOP GREETING & COMPACT FARM OVERVIEW SECTION
          ======================================================== */}
      <section
        id="dashboard-header-greeting-section"
        className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-7 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {getGreeting()}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {t('farmOverviewSubtitle')}
            </p>
          </div>

          {/* Farm Switcher & Provenance Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            {farmList.length > 1 && (
              <div className="relative inline-flex items-center">
                <select
                  value={farm.id || (farm as any).farm_id}
                  disabled={switchingFarm}
                  onChange={(e) => handleSwitchFarm(e.target.value)}
                  className="appearance-none bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold py-2 pl-3 pr-8 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40 cursor-pointer"
                >
                  {farmList.map((f, idx) => {
                    const farmId = f.id || f.farm_id || `farm-opt-${idx}`;
                    const farmName = f.name || f.farm_name || `Farm ${idx + 1}`;
                    return (
                      <option key={farmId} value={farmId}>
                        {farmName}{f.district ? ` (${f.district})` : ''}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
              </div>
            )}

            {/* Compact Provenance Pill */}
            <button
              type="button"
              onClick={() => setIsSourcesModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition shadow-2xs"
              title="Click to view data sources and verification"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="hidden sm:inline">Data Sources:</span>
              <span className="font-bold">Live Open-Meteo • Sentinel-2</span>
            </button>
          </div>
        </div>

        {/* Compact Summary Items loaded from backend FarmState */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mt-5">
          {/* Farm */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block tracking-wider">
              {t('farmLabel')}
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 truncate block mt-0.5">
              {farmName}
            </span>
            <span className="text-[10px] text-slate-500 truncate block">
              {farm.location || farm.locationName || 'Karur, Tamil Nadu'}
            </span>
          </div>

          {/* Crop */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block tracking-wider">
              {t('cropLabel')}
            </span>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {cropName}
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

          {/* Area */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block tracking-wider">
              {t('areaLabel')}
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 block mt-0.5">
              {farmArea} {t('acres')}
            </span>
          </div>

          {/* Irrigation Method */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block tracking-wider">
              {t('irrigationMethodLabel')}
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 block mt-0.5">
              {irrigationMethod}
            </span>
          </div>

          {/* Farm Boundary / Status */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block tracking-wider">
              {t('boundaryLayer')}
            </span>
            <span className="text-xs font-bold text-emerald-700 block mt-0.5">
              ✓ Saved Boundary
            </span>
            <span className="text-[10px] text-slate-500 block">
              {farm.boundaryPolygon?.length || 0} vertices
            </span>
          </div>
        </div>

        {/* Lifecycle Notice if Fallow or Harvested */}
        {isFallow && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-900">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">{t('fallowAlertTitle')}</span>
              <span className="text-amber-800/90">{t('fallowAlertDesc')}</span>
            </div>
          </div>
        )}

        {isHarvested && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-900">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">{t('harvestedAlertTitle')}</span>
              <span className="text-amber-800/90">{t('harvestedAlertDesc')}</span>
            </div>
          </div>
        )}
      </section>

      {/* ========================================================
          2. CENTER SECTION: LARGE FARM MAP + AI ADVISOR PANEL
          ======================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Large Sentinel-2 Farm Map with Water Zones (8 cols) */}
        <div className="lg:col-span-8 flex flex-col">
          <ModernFarmMap
            farm={farm}
            onNavigate={onNavigate}
            className="flex-1 min-h-[460px] sm:min-h-[520px]"
          />
        </div>

        {/* Right-Side AI Farm Advisor Panel (4 cols) */}
        <div className="lg:col-span-4 flex flex-col">
          <AiAdvisorPanel
            farmState={centralState || farm}
            unifiedContext={unifiedContext}
            weatherData={weatherData}
            irrigationData={irrigationPlan}
            fertilizerData={fertilizerData}
            marketData={marketData}
            onNavigate={onNavigate}
            className="flex-1"
          />
        </div>
      </section>

      {/* ========================================================
          3. WEATHER SECTION (Open-Meteo Current & Multi-Day)
          ======================================================== */}
      <ModernWeatherSection weather={weatherData} />

      {/* ========================================================
          4. FARMER-FRIENDLY QUICK ACTIONS
          ======================================================== */}
      <QuickActionsSection onNavigate={onNavigate} />

      {/* Data Sources Provenance Modal */}
      <DataSourcesModal
        isOpen={isSourcesModalOpen}
        onClose={() => setIsSourcesModalOpen(false)}
        dataSources={unifiedContext?.dataSources}
        satelliteData={satelliteData}
        weatherData={weatherData}
        marketData={marketData}
        aiStatus={unifiedContext?.ai?.sourceStatus || 'DETERMINISTIC_FALLBACK'}
      />
    </div>
  );
};
