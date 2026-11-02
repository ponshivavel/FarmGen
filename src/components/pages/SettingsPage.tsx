import React, { useState, useEffect } from 'react';
import {
  User,
  MapPin,
  Sprout,
  Sliders,
  AlertTriangle,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Save,
  Radio,
  Globe,
  Gauge,
  Droplets,
  Layers,
  Sparkles,
  Calendar,
  RefreshCw,
  Plus,
  ArrowRight,
  Shield,
  ShieldCheck,
  Check,
  Ban,
} from 'lucide-react';
import {
  CentralFarmState,
  CropLifecycleStatus,
  FarmerProfile,
  SystemStatus,
  FarmRecord,
} from '../../types/farm';
import {
  fetchCentralFarmState,
  updateCentralFarmState,
  fetchFarmList,
  switchActiveFarm,
  resetToDemoFarm,
  deleteFarm,
  centralStateToFarmRecord,
} from '../../services/farmService';
import {
  fetchFarmerProfile,
  updateFarmerProfile,
  loginFarmer,
  fetchAllFarmers,
  fetchSystemStatus,
  DEFAULT_FARMER,
} from '../../services/farmerService';
import { useLanguage } from '../../context/LanguageContext';
import { clearSatelliteCache } from '../../services/satelliteService';

interface SettingsPageProps {
  onNavigate: (route: string) => void;
  onFarmUpdated?: (farm: FarmRecord) => void;
  onFarmerUpdated?: (farmer: FarmerProfile) => void;
  initialTab?: 'profile' | 'farm' | 'crop' | 'system' | 'danger';
  isNewUserSetup?: boolean;
}

const COMMON_CROPS = [
  'Tomato',
  'Sugarcane',
  'Banana',
  'Paddy (Rice)',
  'Cotton',
  'Maize',
  'Chilli',
  'Onion',
  'Turmeric',
  'Groundnut',
  'Brinjal',
  'Tapioca',
];

const SOIL_TYPES = [
  'Red Loam',
  'Black Clay',
  'Alluvial Loam',
  'Sandy Loam',
  'Clay Loam',
  'Laterite Soil',
];

const IRRIGATION_METHODS = [
  'Drip Irrigation',
  'Sprinkler Irrigation',
  'Furrow / Flood Irrigation',
  'Basin Irrigation',
];

const GROWTH_STAGES = [
  'Nursery / Germination',
  'Vegetative Growth',
  'Flowering & Fruit Setting',
  'Ripening / Fruit Development',
  'Harvest / Maturity',
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onNavigate,
  onFarmUpdated,
  onFarmerUpdated,
  initialTab = 'profile',
  isNewUserSetup = false,
}) => {
  const { language, setLanguage, t } = useLanguage();

  // Active section tab
  const [activeTab, setActiveTab] = useState<'profile' | 'farm' | 'crop' | 'system' | 'danger'>(
    initialTab || 'profile'
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Loading and feedback
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Farmer State
  const [farmer, setFarmer] = useState<FarmerProfile>(DEFAULT_FARMER);
  const [farmerNameInput, setFarmerNameInput] = useState('Murugan');
  const [farmerIdInput, setFarmerIdInput] = useState('FARM001');
  const [allFarmers, setAllFarmers] = useState<FarmerProfile[]>([]);
  const [isSwitchingFarmer, setIsSwitchingFarmer] = useState(false);
  const [newFarmerIdInput, setNewFarmerIdInput] = useState('');
  const [newFarmerNameInput, setNewFarmerNameInput] = useState('');

  // Farm State
  const [farmState, setFarmState] = useState<CentralFarmState | null>(null);
  const [farmList, setFarmList] = useState<any[]>([]);
  const [farmName, setFarmName] = useState('Green Valley Farm');
  const [location, setLocation] = useState('Karur, Tamil Nadu');
  const [district, setDistrict] = useState('Karur');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [areaAcres, setAreaAcres] = useState<number>(4.21);
  const [soilType, setSoilType] = useState('Red Loam');
  const [irrigationMethod, setIrrigationMethod] = useState('Drip Irrigation');
  const [pumpFlowRate, setPumpFlowRate] = useState<number>(4500);

  // Farm Land Marks & Boundary Coordinates
  const [boundaryPoints, setBoundaryPoints] = useState<[number, number][]>([]);

  // Crop Configuration
  const [cropStatus, setCropStatus] = useState<CropLifecycleStatus>('PLANTED');
  const [cropName, setCropName] = useState('Tomato');
  const [cropVariety, setCropVariety] = useState('Arka Rakshak (Hybrid)');
  const [sowingDate, setSowingDate] = useState('2026-07-15');
  const [harvestDate, setHarvestDate] = useState('2026-10-30');
  const [growthStage, setGrowthStage] = useState('Flowering & Fruit Setting');
  const [cropSuggestions, setCropSuggestions] = useState<string[]>([]);
  const [showCropSuggestions, setShowCropSuggestions] = useState(false);

  // System & Preferences
  const [unitPreference, setUnitPreference] = useState<'metric' | 'imperial'>('metric');
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);

  // Modals / Confirmations
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [confirmResetModal, setConfirmResetModal] = useState(false);

  // Load all initial state
  const loadAllData = async () => {
    setIsLoading(true);
    setSaveError(null);
    try {
      // 1. Farmer Profile
      const farmerProfile = await fetchFarmerProfile();
      setFarmer(farmerProfile);
      setFarmerNameInput(farmerProfile.farmer_name);
      setFarmerIdInput(farmerProfile.farmer_id);
      setUnitPreference(farmerProfile.unit_preference || 'metric');
      if (farmerProfile.language && farmerProfile.language !== language) {
        setLanguage(farmerProfile.language);
      }

      // 2. All Farmers for quick switcher
      const farmers = await fetchAllFarmers();
      setAllFarmers(farmers);

      // 3. Central Farm State
      const central = await fetchCentralFarmState();
      if (central) {
        setFarmState(central);
        setFarmName(central.farm_name || 'Green Valley Farm');
        setLocation(central.location || 'Karur, Tamil Nadu');
        setDistrict(central.district || 'Karur');
        setStateName(central.state || 'Tamil Nadu');
        setAreaAcres(central.area_acres || 4.21);
        setSoilType(central.soil_type || 'Red Loam');
        setIrrigationMethod(central.irrigation_method || 'Drip Irrigation');
        setPumpFlowRate(central.pump_flow_rate_lph || 4500);

        const poly: [number, number][] =
          Array.isArray(central.boundary_polygon) && central.boundary_polygon.length >= 3
            ? (central.boundary_polygon as [number, number][])
            : [];
        setBoundaryPoints(poly);

        // Crop fields
        setCropStatus(central.crop_status || 'PLANTED');
        setCropName(central.crop_name || 'Tomato');
        setCropVariety(central.variety || 'Arka Rakshak (Hybrid)');
        setSowingDate(central.sowing_date || '2026-07-15');
        setHarvestDate(central.expected_harvest_date || '2026-10-30');
        setGrowthStage(central.growth_stage || 'Flowering & Fruit Setting');
      }

      // 4. Farm List for farmer
      const listData = await fetchFarmList(farmerProfile.farmer_id);
      if (listData && listData.farms) {
        setFarmList(listData.farms);
      }

      // 5. System Status
      const sys = await fetchSystemStatus();
      setSystemStatus(sys);
    } catch (err: any) {
      console.error('Error loading settings data:', err);
      setSaveError('Failed to synchronize settings with the server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const triggerFeedback = (msg: string) => {
    setSaveSuccess(msg);
    setTimeout(() => {
      setSaveSuccess(null);
    }, 4000);
  };

  // 1. Save Farmer Profile
  const handleSaveProfile = async () => {
    const cleanName = farmerNameInput.trim();
    const cleanId = farmerIdInput.trim();

    if (!cleanName) {
      setSaveError('Farmer name cannot be empty.');
      return;
    }
    if (!cleanId) {
      setSaveError('Farmer ID cannot be empty.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updateFarmerProfile({
        farmer_id: cleanId,
        farmer_name: cleanName,
        language,
        unit_preference: unitPreference,
      });
      setFarmer(updated);
      setFarmerIdInput(updated.farmer_id);
      setFarmerNameInput(updated.farmer_name);
      onFarmerUpdated?.(updated);

      // Re-fetch central farm state to ensure farm's farmer_id is synced
      const central = await fetchCentralFarmState();
      if (central) {
        setFarmState(central);
        onFarmUpdated?.(centralStateToFarmRecord(central));
      }

      triggerFeedback('Saved successfully');
    } catch (err: any) {
      setSaveError(err.message || 'Failed to update farmer profile.');
    } finally {
      setIsSaving(false);
    }
  };

  // Switch or Login Farmer
  const handleFarmerLoginOrSwitch = async (fid: string, fname?: string) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const loggedIn = await loginFarmer(fid, fname);
      setFarmer(loggedIn);
      setFarmerNameInput(loggedIn.farmer_name);
      setFarmerIdInput(loggedIn.farmer_id);
      setIsSwitchingFarmer(false);
      onFarmerUpdated?.(loggedIn);

      // Reload farms for new farmer
      const listData = await fetchFarmList(loggedIn.farmer_id);
      setFarmList(listData.farms || []);

      // Reload central farm state
      const central = await fetchCentralFarmState();
      setFarmState(central);
      if (central) {
        setFarmName(central.farm_name);
        setCropName(central.crop_name || '');
        setCropStatus(central.crop_status);
        onFarmUpdated?.(centralStateToFarmRecord(central));
      }

      triggerFeedback(`Logged in as ${loggedIn.farmer_name} (${loggedIn.farmer_id})`);
    } catch (err: any) {
      setSaveError(err.message || 'Failed to switch farmer.');
    } finally {
      setIsSaving(false);
    }
  };

  // 2. Save Farm Details
  const handleSaveFarm = async () => {
    const cleanFarmName = farmName.trim();
    const cleanCropName = cropName.trim();

    if (!cleanFarmName) {
      setSaveError('Farm name cannot be empty.');
      return;
    }
    if (!cleanCropName) {
      setSaveError('Crop name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updateCentralFarmState({
        farm_id: farmState?.farm_id,
        farm_name: cleanFarmName,
        crop_name: cleanCropName,
        crop_status: 'PLANTED',
        location: location.trim() || 'Karur, Tamil Nadu',
        district: district.trim() || 'Karur',
        state: stateName.trim() || 'Tamil Nadu',
        area_acres: Number(areaAcres) > 0 ? Number(areaAcres) : 4.21,
        soil_type: soilType,
        irrigation_method: irrigationMethod,
        pump_flow_rate_lph: Number(pumpFlowRate),
        boundary_polygon: boundaryPoints.length >= 3 ? boundaryPoints : undefined,
      });
      setFarmState(updated);
      if (updated.boundary_polygon && updated.boundary_polygon.length >= 3) {
        setBoundaryPoints(updated.boundary_polygon as [number, number][]);
        try {
          localStorage.setItem(`farmgen_landmarks_completed_${farmer.farmer_id}`, 'true');
        } catch (_) {}
      }
      onFarmUpdated?.(centralStateToFarmRecord(updated));
      triggerFeedback('Farm details & landmarks saved successfully');
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save farm details.');
    } finally {
      setIsSaving(false);
    }
  };

  // Landmark Generation & Editing Helpers
  const handleGenerateDefaultLandmarks = () => {
    const centerLat = farmState?.coordinates?.lat || 10.95738;
    const centerLng = farmState?.coordinates?.lng || 78.08198;
    // Calculate square box based on area (1 acre ≈ 63m side ≈ 0.0006 deg)
    const factor = Math.sqrt(Number(areaAcres) > 0 ? Number(areaAcres) : 4.21) * 0.0006;
    const newPoints: [number, number][] = [
      [Number((centerLat + factor).toFixed(6)), Number((centerLng - factor).toFixed(6))], // Point 1: NW
      [Number((centerLat + factor).toFixed(6)), Number((centerLng + factor).toFixed(6))], // Point 2: NE
      [Number((centerLat - factor).toFixed(6)), Number((centerLng + factor).toFixed(6))], // Point 3: SE
      [Number((centerLat - factor).toFixed(6)), Number((centerLng - factor).toFixed(6))], // Point 4: SW
    ];
    setBoundaryPoints(newPoints);
    triggerFeedback('Auto-generated 4 corner landmarks around your field center.');
  };

  const handleLoadDemoLandmarks = () => {
    const demoPoints: [number, number][] = [
      [10.95786, 78.08122],
      [10.95801, 78.08244],
      [10.95746, 78.08258],
      [10.95686, 78.08249],
      [10.95674, 78.08136],
    ];
    setBoundaryPoints(demoPoints);
    triggerFeedback('Loaded 5 standard field boundary landmarks.');
  };

  const handleUpdateLandmarkPoint = (index: number, latOrLng: 'lat' | 'lng', val: number) => {
    setBoundaryPoints((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      const [currentLat, currentLng] = next[index];
      next[index] = latOrLng === 'lat' ? [val, currentLng] : [currentLat, val];
      return next;
    });
  };

  const handleAddLandmarkPoint = () => {
    setBoundaryPoints((prev) => {
      if (prev.length === 0) {
        const centerLat = farmState?.coordinates?.lat || 10.95738;
        const centerLng = farmState?.coordinates?.lng || 78.08198;
        return [[centerLat, centerLng]];
      }
      const last = prev[prev.length - 1];
      return [...prev, [Number((last[0] + 0.0004).toFixed(6)), Number((last[1] + 0.0004).toFixed(6))]];
    });
  };

  const handleRemoveLandmarkPoint = (index: number) => {
    setBoundaryPoints((prev) => prev.filter((_, i) => i !== index));
  };

  // Landmark Completion and proceed to Dashboard
  const handleSaveLandmarksAndProceed = async () => {
    let pointsToSave = [...boundaryPoints];
    if (pointsToSave.length < 3) {
      // Auto-generate 4 corner coordinates if user didn't enter at least 3 points
      const centerLat = farmState?.coordinates?.lat || 10.95738;
      const centerLng = farmState?.coordinates?.lng || 78.08198;
      const factor = Math.sqrt(Number(areaAcres) > 0 ? Number(areaAcres) : 4.21) * 0.0006;
      pointsToSave = [
        [Number((centerLat + factor).toFixed(6)), Number((centerLng - factor).toFixed(6))],
        [Number((centerLat + factor).toFixed(6)), Number((centerLng + factor).toFixed(6))],
        [Number((centerLat - factor).toFixed(6)), Number((centerLng + factor).toFixed(6))],
        [Number((centerLat - factor).toFixed(6)), Number((centerLng - factor).toFixed(6))],
      ];
      setBoundaryPoints(pointsToSave);
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updateCentralFarmState({
        farm_id: farmState?.farm_id,
        farm_name: farmName.trim() || 'Green Valley Farm',
        crop_name: cropName.trim() || 'Tomato',
        crop_status: 'PLANTED',
        location: location.trim() || 'Karur, Tamil Nadu',
        district: district.trim() || 'Karur',
        state: stateName.trim() || 'Tamil Nadu',
        area_acres: Number(areaAcres) > 0 ? Number(areaAcres) : 4.21,
        soil_type: soilType,
        irrigation_method: irrigationMethod,
        pump_flow_rate_lph: Number(pumpFlowRate),
        boundary_polygon: pointsToSave,
      });

      setFarmState(updated);
      setBoundaryPoints((updated.boundary_polygon || pointsToSave) as [number, number][]);
      onFarmUpdated?.(centralStateToFarmRecord(updated));

      try {
        localStorage.setItem(`farmgen_landmarks_completed_${farmer.farmer_id}`, 'true');
      } catch (_) {}

      triggerFeedback('Farm land marks created successfully! Loading dashboard...');
      setTimeout(() => {
        onNavigate('/dashboard');
      }, 700);
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save farm land marks.');
    } finally {
      setIsSaving(false);
    }
  };

  // Switch active farm
  const handleSwitchFarm = async (targetFarmId: string) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const result = await switchActiveFarm(targetFarmId);
      if (result.success && result.farm) {
        const central = result.farm;
        setFarmState(central);
        setFarmName(central.farm_name);
        setLocation(central.location);
        setDistrict(central.district || '');
        setStateName(central.state || 'Tamil Nadu');
        setAreaAcres(central.area_acres);
        setSoilType(central.soil_type);
        setIrrigationMethod(central.irrigation_method || 'Drip Irrigation');
        setPumpFlowRate(central.pump_flow_rate_lph || 4500);

        setCropStatus(central.crop_status);
        setCropName(central.crop_name || '');
        setCropVariety(central.variety || '');
        setSowingDate(central.sowing_date || '');
        setHarvestDate(central.expected_harvest_date || '');
        setGrowthStage(central.growth_stage || '');

        triggerFeedback(`Active farm switched to ${central.farm_name}.`);
      }
    } catch (err: any) {
      setSaveError(err.message || 'Failed to switch farm.');
    } finally {
      setIsSaving(false);
    }
  };

  // 3. Save Crop Configuration
  const handleSaveCrop = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updateCentralFarmState({
        farm_id: farmState?.farm_id,
        crop_status: cropStatus,
        crop_name: cropStatus === 'NOT_PLANTED' ? null : cropName.trim(),
        variety: cropStatus === 'NOT_PLANTED' ? null : cropVariety.trim(),
        sowing_date: cropStatus === 'NOT_PLANTED' ? null : sowingDate,
        expected_harvest_date: cropStatus === 'NOT_PLANTED' ? null : harvestDate,
        growth_stage: cropStatus === 'NOT_PLANTED' ? null : growthStage,
      });
      setFarmState(updated);
      triggerFeedback('Crop configuration synchronized across all FarmGen models.');
    } catch (err: any) {
      setSaveError(err.message || 'Failed to update crop configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  // 4. Save System Preferences
  const handleSavePreferences = async (newLang: 'en' | 'ta', newUnit: 'metric' | 'imperial') => {
    setLanguage(newLang);
    setUnitPreference(newUnit);
    try {
      await updateFarmerProfile({
        farmer_id: farmer.farmer_id,
        language: newLang,
        unit_preference: newUnit,
      });
      triggerFeedback('Preferences updated.');
    } catch (err) {
      console.warn('Failed to save preference:', err);
    }
  };

  // 5. Reset to Demo Farm
  const handleResetDemo = async () => {
    setIsSaving(true);
    setConfirmResetModal(false);
    try {
      const resetFarm = await resetToDemoFarm();
      clearSatelliteCache();
      await loadAllData();
      triggerFeedback('Reset to Green Valley Demo Farm successfully.');
      onFarmUpdated?.(resetFarm);
    } catch (err: any) {
      setSaveError(err.message || 'Failed to reset demo farm.');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete current farm
  const handleDeleteFarm = async () => {
    setIsSaving(true);
    setConfirmDeleteModal(false);
    try {
      await deleteFarm(farmState?.farm_id);
      await loadAllData();
      triggerFeedback('Farm deleted successfully.');
    } catch (err: any) {
      setSaveError(err.message || 'Failed to delete farm.');
    } finally {
      setIsSaving(false);
    }
  };

  // Autocomplete filter for crop name
  const handleCropInputChange = (val: string) => {
    setCropName(val);
    if (!val.trim()) {
      setCropSuggestions([]);
      setShowCropSuggestions(false);
      return;
    }
    const filtered = COMMON_CROPS.filter((c) =>
      c.toLowerCase().includes(val.toLowerCase())
    );
    setCropSuggestions(filtered);
    setShowCropSuggestions(filtered.length > 0);
  };

  const handleSelectCrop = (crop: string) => {
    setCropName(crop);
    setShowCropSuggestions(false);
  };

  const initials = farmer.farmer_name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'FM';

  if (isLoading) {
    return (
      <div id="settings-loading-view" className="py-20 flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-slate-600 text-sm font-medium">Loading FarmGen Settings & Profile...</p>
      </div>
    );
  }

  return (
    <div id="settings-page" className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* New User Onboarding Step 1 Banner */}
      {isNewUserSetup && (
        <div
          id="new-user-welcome-callout"
          className="p-5 sm:p-6 rounded-3xl bg-linear-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-lg relative overflow-hidden"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold tracking-wide uppercase">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>New Farmer Onboarding • Step 1 of 2</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Create Your Farm Land Marks
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
                Welcome to FarmGen! Before viewing your dashboard, you need to establish your farm land marks.
                This coordinates your field boundary for live Sentinel-2 satellite vegetation indexes (NDVI/NDRE), daily FAO-56 evapotranspiration (ET₀), and localized weather monitoring.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveLandmarksAndProceed}
                className="px-5 py-2.5 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs sm:text-sm font-bold transition shadow-xs flex items-center gap-2"
              >
                <span>Save & Go to Dashboard</span>
                <ArrowRight className="w-4 h-4 text-emerald-600" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              Central Source of Truth
            </span>
            <span className="text-xs text-slate-400 font-mono">Profile & Configuration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            Settings & Farm Intelligence Hub
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage your farmer profile, multi-farm registry, field landmarks, live crop lifecycle, and system telemetry.
          </p>
        </div>

        {/* Global Feedback Toast */}
        {saveSuccess && (
          <div
            id="settings-save-success-alert"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold shadow-xs animate-in fade-in"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveSuccess}</span>
          </div>
        )}

        {saveError && (
          <div
            id="settings-save-error-alert"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold shadow-xs animate-in fade-in"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        <button
          type="button"
          id="tab-farmer-profile"
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            activeTab === 'profile'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Farmer Profile</span>
        </button>

        <button
          type="button"
          id="tab-farm-management"
          onClick={() => setActiveTab('farm')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            activeTab === 'farm'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>My Farm Map</span>
          {(isNewUserSetup || boundaryPoints.length < 3) && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-400 text-amber-950 font-bold uppercase tracking-wider">
              Step 1
            </span>
          )}
        </button>

        <button
          type="button"
          id="tab-crop-config"
          onClick={() => setActiveTab('crop')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            activeTab === 'crop'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Sprout className="w-4 h-4" />
          <span>Crop Details</span>
        </button>

        <button
          type="button"
          id="tab-system-preferences"
          onClick={() => setActiveTab('system')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            activeTab === 'system'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Preferences</span>
        </button>

        <button
          type="button"
          id="tab-danger-zone"
          onClick={() => setActiveTab('danger')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            activeTab === 'danger'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Farm</span>
        </button>
      </div>

      {/* ========================================================
          SECTION 1: FARMER PROFILE
          ======================================================== */}
      {activeTab === 'profile' && (
        <div id="settings-farmer-profile-section" className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-700 text-white font-bold text-xl flex items-center justify-center shadow-xs">
                  {initials}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{farmer.farmer_name}</h2>
                  <p className="text-xs font-semibold text-emerald-700">
                    Farmer • <span className="font-mono">{farmer.farmer_id}</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">Primary FarmGen account identity</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  id="switch-farmer-toggle-btn"
                  onClick={() => setIsSwitchingFarmer(!isSwitchingFarmer)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition"
                >
                  {isSwitchingFarmer ? 'Close Switcher' : 'Switch / Login Farmer'}
                </button>
              </div>
            </div>

            {/* Switch / Login Box */}
            {isSwitchingFarmer && (
              <div
                id="farmer-switch-panel"
                className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 animate-in fade-in"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Switch or Register Farmer</h3>
                  <span className="text-xs text-slate-500">Unique Farmer ID required</span>
                </div>

                {/* List of registered farmers */}
                {allFarmers.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">Select Existing Farmer:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {allFarmers.map((f) => (
                        <button
                          key={f.farmer_id}
                          type="button"
                          onClick={() => handleFarmerLoginOrSwitch(f.farmer_id, f.farmer_name)}
                          className={`p-3 rounded-xl border text-left flex items-center justify-between transition ${
                            f.farmer_id === farmer.farmer_id
                              ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20'
                              : 'bg-white border-slate-200 hover:border-emerald-200'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-900">{f.farmer_name}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{f.farmer_id}</p>
                          </div>
                          {f.farmer_id === farmer.farmer_id && (
                            <Check className="w-4 h-4 text-emerald-600" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Login or create new Farmer ID */}
                <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row items-center gap-3">
                  <input
                    type="text"
                    id="new-farmer-id-input"
                    placeholder="Farmer ID (e.g. FARM002)"
                    value={newFarmerIdInput}
                    onChange={(e) => setNewFarmerIdInput(e.target.value)}
                    className="w-full sm:w-1/2 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                  <input
                    type="text"
                    id="new-farmer-name-input"
                    placeholder="Farmer Name (e.g. Selvam)"
                    value={newFarmerNameInput}
                    onChange={(e) => setNewFarmerNameInput(e.target.value)}
                    className="w-full sm:w-1/2 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    id="submit-farmer-login-btn"
                    disabled={!newFarmerIdInput.trim() || isSaving}
                    onClick={() =>
                      handleFarmerLoginOrSwitch(
                        newFarmerIdInput.trim(),
                        newFarmerNameInput.trim() || undefined
                      )
                    }
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 transition whitespace-nowrap"
                  >
                    Login / Create
                  </button>
                </div>
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    id="switch-to-admin-btn"
                    onClick={() => onNavigate('/admin')}
                    className="text-[11px] text-slate-400 hover:text-emerald-700 font-medium inline-flex items-center gap-1.5 transition"
                  >
                    <Shield className="w-3 h-3 text-slate-400" />
                    <span>System Admin Portal &rarr;</span>
                  </button>
                </div>
              </div>
            )}

            {/* Edit Farmer Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="farmer-id-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('farmerId')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    id="farmer-id-input"
                    value={farmerIdInput}
                    onChange={(e) => setFarmerIdInput(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    placeholder="e.g. FMR001"
                  />
                  <ShieldCheck className="w-4 h-4 text-emerald-600 absolute right-3.5 top-3" />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Unique identifier used across satellite, irrigation and farm records.
                </p>
              </div>

              <div>
                <label htmlFor="farmer-name-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('farmerName')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id="farmer-name-input"
                  value={farmerNameInput}
                  onChange={(e) => setFarmerNameInput(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Farmer Murugan"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Shown in the top header and navigation cards.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                id="save-farmer-profile-btn"
                disabled={isSaving}
                onClick={handleSaveProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-xs transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Farmer Profile'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SECTION 2: FARM MANAGEMENT
          ======================================================== */}
      {activeTab === 'farm' && (
        <div id="settings-farm-management-section" className="space-y-6">
          {/* New User Landmark Creation Guidance Banner */}
          {(isNewUserSetup || boundaryPoints.length < 3) && (
            <div
              id="new-user-landmark-setup-banner"
              className="p-6 rounded-3xl bg-linear-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-md relative overflow-hidden"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Onboarding Priority • Step 1</span>
                  </div>
                  <h3 className="text-xl font-black text-white tracking-tight">
                    Establish Your Farm Land Marks
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed">
                    Welcome to FarmGen! You are directed to this page so you can create your farm land marks before accessing the main dashboard.
                    Defining your field boundary polygon allows our system to lock onto your precise GPS coordinates, retrieve Sentinel-2 satellite vegetation imagery (NDVI/NDRE), compute daily water evapotranspiration (ET₀), and generate tailored crop advisories.
                  </p>
                </div>
                <button
                  type="button"
                  id="header-save-landmarks-btn"
                  onClick={handleSaveLandmarksAndProceed}
                  className="px-5 py-3 rounded-2xl bg-white text-emerald-800 hover:bg-emerald-50 font-bold text-xs sm:text-sm shadow-md transition flex items-center gap-2 shrink-0 self-start sm:self-center"
                >
                  <span>Complete & Open Dashboard</span>
                  <ArrowRight className="w-4 h-4 text-emerald-600" />
                </button>
              </div>
            </div>
          )}

          {/* Active Farm Switcher Card */}
          {farmList.length > 1 && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Registered Farms for {farmer.farmer_name}
                </span>
                <span className="text-xs text-emerald-700 font-semibold">
                  {farmList.length} Farms Available
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {farmList.map((f) => {
                  const isActive = f.farm_id === farmState?.farm_id;
                  return (
                    <button
                      key={f.farm_id}
                      type="button"
                      id={`switch-farm-${f.farm_id}`}
                      onClick={() => handleSwitchFarm(f.farm_id)}
                      className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between ${
                        isActive
                          ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">{f.farm_name}</p>
                        <p className="text-[11px] text-slate-500">{f.location || 'Karur, TN'}</p>
                        <span className="text-[10px] font-semibold text-emerald-700">
                          {f.area_acres} Acres • {f.crop_name || 'No Crop'}
                        </span>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Farm Details Form */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Farm Location & Physical Parameters</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Saved in central database. Used for satellite coordinates, weather grid, and irrigation calculation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="farm-name-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('farmName')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id="farm-name-input"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Green Valley Farm"
                />
              </div>

              <div>
                <label htmlFor="farm-crop-input-settings" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('cropName')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id="farm-crop-input-settings"
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Tomato"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Primary crop currently cultivated on this farm.
                </p>
              </div>

              <div>
                <label htmlFor="farm-area-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('areaLabel')} (Acres)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    max="1000"
                    id="farm-area-input"
                    value={areaAcres}
                    onChange={(e) => setAreaAcres(parseFloat(e.target.value) || 0)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs font-semibold text-slate-400">
                    Acres (~{(areaAcres * 0.404686).toFixed(2)} Ha)
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="farm-location-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Location (District, State)
                </label>
                <input
                  type="text"
                  id="farm-location-input"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    const parts = e.target.value.split(',');
                    if (parts[0]) setDistrict(parts[0].trim());
                    if (parts[1]) setStateName(parts[1].trim());
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Karur, Tamil Nadu"
                />
              </div>

              <div>
                <label htmlFor="farm-soil-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Soil Type
                </label>
                <select
                  id="farm-soil-select"
                  value={soilType}
                  onChange={(e) => setSoilType(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
                >
                  {SOIL_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="farm-irrigation-method-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t('irrigationMethodLabel')}
                </label>
                <select
                  id="farm-irrigation-method-select"
                  value={irrigationMethod}
                  onChange={(e) => setIrrigationMethod(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
                >
                  {IRRIGATION_METHODS.map((im) => (
                    <option key={im} value={im}>
                      {im}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="farm-pump-flow-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Pump Flow Rate (Liters / Hour)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="100"
                    min="500"
                    max="100000"
                    id="farm-pump-flow-input"
                    value={pumpFlowRate}
                    onChange={(e) => setPumpFlowRate(parseInt(e.target.value) || 0)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs font-semibold text-slate-400">
                    LPH
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Tip: A 5 HP pump usually delivers about 15,000 to 20,000 litres per hour.
                </p>
              </div>
            </div>

            {/* Comprehensive Farm Land Marks Studio */}
            <div id="farm-landmarks-studio" className="p-5 sm:p-6 rounded-3xl bg-slate-50/80 border border-slate-200/90 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">Farm Land Marks & Field Perimeter</h4>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        boundaryPoints.length >= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                      }`}>
                        {boundaryPoints.length >= 3 ? `${boundaryPoints.length} Land Marks Plotted` : 'Land Marks Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {boundaryPoints.length >= 3
                        ? `Boundary established with ${boundaryPoints.length} GPS landmark corners (~${areaAcres} acres)`
                        : 'No landmarks plotted yet. Auto-generate standard corners or plot on interactive map.'}
                    </p>
                  </div>
                </div>

                {/* Quick Landmark Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="auto-generate-landmarks-btn"
                    onClick={handleGenerateDefaultLandmarks}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-300 rounded-xl text-xs font-bold transition shadow-2xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Auto-Generate 4 Corner Land Marks</span>
                  </button>

                  <button
                    type="button"
                    id="edit-boundary-from-settings-btn"
                    onClick={() => onNavigate('/my-farm')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-slate-700 hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold transition shadow-2xs"
                  >
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Plot on Satellite Map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadDemoLandmarks}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl text-xs font-medium transition"
                  >
                    <span>Demo Field</span>
                  </button>
                </div>
              </div>

              {/* Landmark Coordinates Grid/Table */}
              {boundaryPoints.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Corner Landmark Vertices (Latitude, Longitude)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddLandmarkPoint}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Corner Landmark</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {boundaryPoints.map((pt, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2 relative group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 uppercase">
                            Landmark #{idx + 1}
                          </span>
                          {boundaryPoints.length > 3 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLandmarkPoint(idx)}
                              className="text-slate-400 hover:text-rose-500 transition p-0.5 rounded-sm"
                              title="Remove this landmark"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <div>
                            <label className="text-[10px] font-medium text-slate-400 uppercase">Lat</label>
                            <input
                              type="number"
                              step="0.00001"
                              value={pt[0]}
                              onChange={(e) => handleUpdateLandmarkPoint(idx, 'lat', parseFloat(e.target.value) || 0)}
                              className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-200 text-slate-800 font-mono focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-slate-400 uppercase">Lng</label>
                            <input
                              type="number"
                              step="0.00001"
                              value={pt[1]}
                              onChange={(e) => handleUpdateLandmarkPoint(idx, 'lng', parseFloat(e.target.value) || 0)}
                              className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-200 text-slate-800 font-mono focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-6 px-4 rounded-2xl bg-white border border-dashed border-amber-300 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 mx-auto flex items-center justify-center">
                    <MapPin className="w-6 h-6" />
                  </div>
                  <div>
                    <h5 className="text-sm font-bold text-slate-800">No Farm Land Marks Created Yet</h5>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Click "Auto-Generate 4 Corner Land Marks" to instantly construct boundary coordinates around your field center, or plot directly on the satellite map.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateDefaultLandmarks}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Generate Land Marks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/my-farm')}
                      className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Plot on Satellite Map</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Landmark Completion Action Bar */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {boundaryPoints.length >= 3
                      ? `Boundary landmarks validated (${boundaryPoints.length} corners). Ready to unlock full farm analytics.`
                      : 'At least 3 corner landmarks required to establish your farm perimeter.'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    id="save-farm-details-btn"
                    disabled={isSaving}
                    onClick={handleSaveFarm}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 shadow-2xs transition disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </button>

                  <button
                    type="button"
                    id="save-landmarks-proceed-btn"
                    disabled={isSaving}
                    onClick={handleSaveLandmarksAndProceed}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-md transition disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSaving ? 'Saving Land Marks...' : 'Save Land Marks & Proceed to Dashboard'}</span>
                    <ArrowRight className="w-4 h-4 ml-0.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SECTION 3: CROP CONFIGURATION (CRITICAL)
          ======================================================== */}
      {activeTab === 'crop' && (
        <div id="settings-crop-config-section" className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
                  Critical Agronomic State
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">Crop Identity & Lifecycle Status</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                The farmer is the source of truth for crop identity. All irrigation, fertilizer, and market recommendations immediately update to this crop.
              </p>
            </div>

            {/* 1. Crop Status Segmented Control */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Crop Lifecycle Status
              </label>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  id="crop-status-not-planted-btn"
                  onClick={() => setCropStatus('NOT_PLANTED')}
                  className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1.5 ${
                    cropStatus === 'NOT_PLANTED'
                      ? 'bg-slate-100 border-slate-400 text-slate-900 font-bold ring-2 ring-slate-400/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <Ban className="w-5 h-5 text-slate-500" />
                  <span className="text-xs sm:text-sm">Not Planted</span>
                  <span className="text-[10px] text-slate-400">Fallow / Bare Field</span>
                </button>

                <button
                  type="button"
                  id="crop-status-planted-btn"
                  onClick={() => setCropStatus('PLANTED')}
                  className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1.5 ${
                    cropStatus === 'PLANTED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-emerald-50/50 font-medium'
                  }`}
                >
                  <Sprout className="w-5 h-5 text-emerald-600" />
                  <span className="text-xs sm:text-sm">Planted (Active)</span>
                  <span className="text-[10px] text-emerald-600">Active Crop Growth</span>
                </button>

                <button
                  type="button"
                  id="crop-status-harvested-btn"
                  onClick={() => setCropStatus('HARVESTED')}
                  className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1.5 ${
                    cropStatus === 'HARVESTED'
                      ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold ring-2 ring-amber-400/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-amber-50/50 font-medium'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5 text-amber-600" />
                  <span className="text-xs sm:text-sm">Harvested</span>
                  <span className="text-[10px] text-amber-600">Harvest Cycle Complete</span>
                </button>
              </div>

              {cropStatus === 'NOT_PLANTED' && (
                <div
                  id="not-planted-info-banner"
                  className="mt-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800">Field marked as Not Planted:</span>
                    <p className="mt-0.5">
                      Smart Irrigation and Fertilizer engines will pause recommendations. Satellite NDVI/NDWI will continue monitoring bare soil and weed cover.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Crop Details (Visible when Planted or Harvested) */}
            <div className={`space-y-5 transition-opacity ${cropStatus === 'NOT_PLANTED' ? 'opacity-40 pointer-events-none' : ''}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Crop Name with autocomplete */}
                <div className="relative">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Crop Name (Free-form text with suggestions)
                  </label>
                  <input
                    type="text"
                    id="crop-name-input"
                    value={cropName}
                    onChange={(e) => handleCropInputChange(e.target.value)}
                    onFocus={() => setShowCropSuggestions(cropSuggestions.length > 0)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    placeholder="e.g. Tomato, Sugarcane, Banana..."
                  />

                  {/* Autocomplete dropdown */}
                  {showCropSuggestions && cropSuggestions.length > 0 && (
                    <div
                      id="crop-autocomplete-dropdown"
                      className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-2xl shadow-lg max-h-48 overflow-y-auto"
                    >
                      {cropSuggestions.map((crop) => (
                        <button
                          key={crop}
                          type="button"
                          onClick={() => handleSelectCrop(crop)}
                          className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition"
                        >
                          {crop}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Common Quick Chips */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {['Tomato', 'Sugarcane', 'Banana', 'Paddy (Rice)', 'Cotton'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleSelectCrop(c)}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-lg border transition ${
                          cropName.toLowerCase() === c.toLowerCase()
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-800 font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Variety / Hybrid */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Variety / Hybrid Name
                  </label>
                  <input
                    type="text"
                    id="crop-variety-input"
                    value={cropVariety}
                    onChange={(e) => setCropVariety(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    placeholder="e.g. Arka Rakshak (Hybrid)"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Used for precise duration and fertilizer split calculation.
                  </p>
                </div>

                {/* Sowing Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Sowing Date
                  </label>
                  <input
                    type="date"
                    id="crop-sowing-date-input"
                    value={sowingDate}
                    onChange={(e) => setSowingDate(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Expected Harvest Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Expected Harvest Date
                  </label>
                  <input
                    type="date"
                    id="crop-harvest-date-input"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Growth Stage */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Current Growth Stage
                  </label>
                  <select
                    id="crop-growth-stage-select"
                    value={growthStage}
                    onChange={(e) => setGrowthStage(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    {GROWTH_STAGES.map((gs) => (
                      <option key={gs} value={gs}>
                        {gs}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                id="save-crop-configuration-btn"
                disabled={isSaving}
                onClick={handleSaveCrop}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-xs transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Crop Profile'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SECTION 4: SYSTEM & PREFERENCES
          ======================================================== */}
      {activeTab === 'system' && (
        <div id="settings-system-preferences-section" className="space-y-6">
          {/* Preferences Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">User Interface Preferences</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Saved to your farmer profile and synchronized across all sessions.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Language Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Display Language / மொழி
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    id="lang-en-btn"
                    onClick={() => handleSavePreferences('en', unitPreference)}
                    className={`p-3.5 rounded-2xl border text-center transition flex items-center justify-center gap-2 ${
                      language === 'en'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs sm:text-sm">English</span>
                  </button>

                  <button
                    type="button"
                    id="lang-ta-btn"
                    onClick={() => handleSavePreferences('ta', unitPreference)}
                    className={`p-3.5 rounded-2xl border text-center transition flex items-center justify-center gap-2 ${
                      language === 'ta'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs sm:text-sm">தமிழ் (Tamil)</span>
                  </button>
                </div>
              </div>

              {/* Unit Preference */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Unit System
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    id="unit-metric-btn"
                    onClick={() => handleSavePreferences(language as any, 'metric')}
                    className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1 ${
                      unitPreference === 'metric'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="text-xs sm:text-sm">Metric</span>
                    <span className="text-[10px] text-slate-400">Acres, Liters, mm, °C</span>
                  </button>

                  <button
                    type="button"
                    id="unit-imperial-btn"
                    onClick={() => handleSavePreferences(language as any, 'imperial')}
                    className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1 ${
                      unitPreference === 'imperial'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="text-xs sm:text-sm">Imperial</span>
                    <span className="text-[10px] text-slate-400">Acres, Gallons, in, °F</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Real Data Sources & Telemetry Status Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Live Data Services & Telemetry</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real operational status of backend services. No API keys or secret credentials exposed to farmer.
                </p>
              </div>

              <button
                type="button"
                id="refresh-system-status-btn"
                disabled={isRefreshingStatus}
                onClick={async () => {
                  setIsRefreshingStatus(true);
                  const sys = await fetchSystemStatus();
                  setSystemStatus(sys);
                  setIsRefreshingStatus(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingStatus ? 'animate-spin' : ''}`} />
                <span>Check Status</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Sentinel-2 Satellite */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Sentinel-2 Satellite Imagery</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Copernicus / Google Earth Engine (10m MultiSpectral)
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">NDVI & NDWI Processing</span>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${
                    systemStatus?.sentinel2.isReal
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {systemStatus?.sentinel2.status || 'Active'}
                </span>
              </div>

              {/* Weather Service */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Live Weather & ET0 Grid</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Open-Meteo High-Resolution (1.5km ECMWF / DWD)
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">Hourly & 7-Day Forecast</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 whitespace-nowrap">
                  {systemStatus?.weather.status || 'Live'}
                </span>
              </div>

              {/* Market Intelligence */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Gauge className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Agmarknet / eNAM Mandi Prices</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Govt of India Agmarknet APMC Wholesale Feeds
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">Real Karur & Tamil Nadu Mandis</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 whitespace-nowrap">
                  {systemStatus?.market.status || 'Live'}
                </span>
              </div>

              {/* AI Farm Advisor */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">AI Agronomic Intelligence</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Gemini 2.5 Flash Agronomic Engine
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">Field Context Grounding</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-purple-100 text-purple-800 whitespace-nowrap">
                  {systemStatus?.aiAdvisor.status || 'Operational'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SECTION 5: DANGER ZONE & DATA RESET
          ======================================================== */}
      {activeTab === 'danger' && (
        <div id="settings-danger-zone-section" className="space-y-6">
          <div className="bg-white rounded-3xl border border-rose-200 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Danger Zone & Database Reset</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Actions here alter or reset persistent backend storage. Proceed with caution.
                </p>
              </div>
            </div>

            <div className="space-y-4 divide-y divide-slate-100">
              {/* Reset to Demo Farm */}
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Reset to Green Valley Demo Farm</h3>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
                    Restores the standard 4.21-acre Green Valley Farm polygon in Karur, Tamil Nadu with Tomato (Arka Rakshak Hybrid) and default soil test parameters.
                  </p>
                </div>
                <button
                  type="button"
                  id="reset-demo-farm-btn"
                  onClick={() => setConfirmResetModal(true)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition whitespace-nowrap inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4 text-slate-600" />
                  <span>Reset Demo Farm</span>
                </button>
              </div>

              {/* Clear Cached Satellite & Analysis Data */}
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Clear Satellite & Telemetry Cache</h3>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
                    Wipes client and browser cache for Sentinel-2 tiles, weather data, and market summaries to force full live queries.
                  </p>
                </div>
                <button
                  type="button"
                  id="clear-cache-btn"
                  onClick={() => {
                    clearSatelliteCache();
                    triggerFeedback('Satellite and local telemetry cache cleared.');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition whitespace-nowrap inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4 text-slate-600" />
                  <span>Clear Cache</span>
                </button>
              </div>

              {/* Delete Current Farm */}
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-rose-700">Delete Current Active Farm</h3>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
                    Permanently deletes '{farmState?.farm_name}' from the backend database. If another farm exists, it becomes active.
                  </p>
                </div>
                <button
                  type="button"
                  id="delete-farm-btn"
                  onClick={() => setConfirmDeleteModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition whitespace-nowrap inline-flex items-center gap-2 shadow-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Farm</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reset Demo Confirmation Modal */}
      {confirmResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Reset to Demo Farm?</h3>
              <p className="text-xs text-slate-500 mt-1">
                This will reset active farm configuration back to Green Valley Farm (4.21 acres, Tomato, Karur, Tamil Nadu).
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetModal(false)}
                className="w-1/2 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                id="confirm-reset-demo-btn"
                onClick={handleResetDemo}
                className="w-1/2 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Farm Confirmation Modal */}
      {confirmDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Delete Farm?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to delete <span className="font-semibold text-slate-800">{farmState?.farm_name}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteModal(false)}
                className="w-1/2 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                id="confirm-delete-farm-btn"
                onClick={handleDeleteFarm}
                className="w-1/2 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
