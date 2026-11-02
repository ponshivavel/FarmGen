import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Pencil,
  Plus,
  CheckCircle2,
  AlertCircle,
  Sprout,
  Sparkles,
  Info,
  RotateCcw,
  X,
} from 'lucide-react';
import { FarmRecord } from '../../types/farm';
import {
  getFarm,
  saveFarm,
  updateFarm,
  deleteFarm,
  resetToDemoFarm,
} from '../../services/farmService';
import { FarmMap } from '../farm/FarmMap';
import { FarmForm } from '../farm/FarmForm';
import { SavedFarmSummary } from '../farm/SavedFarmSummary';
import { DeleteConfirmModal } from '../farm/DeleteConfirmModal';
import {
  geoJSONToLatLngs,
  latLngsToGeoJSON,
  calculateGeodesicArea,
  convertArea,
  calculatePolygonCenter,
} from '../../utils/geoUtils';

interface MyFarmPageProps {
  onNavigate?: (route: string) => void;
  onFarmUpdated?: (farm: FarmRecord) => void;
}

export const MyFarmPage: React.FC<MyFarmPageProps> = ({ onNavigate, onFarmUpdated }) => {
  const [farm, setFarm] = useState<FarmRecord | null>(null);
  const [boundary, setBoundary] = useState<[number, number][]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'view' | 'edit' | 'create'>('view');
  const [isDrawing, setIsDrawing] = useState(false);
  const [isEditingBoundary, setIsEditingBoundary] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [locationOverride, setLocationOverride] = useState<string | undefined>(undefined);

  // 1. Initial Load of Farm Profile
  useEffect(() => {
    async function loadFarmData() {
      setIsLoading(true);
      try {
        const loaded = await getFarm();
        if (loaded) {
          setFarm(loaded);
          const coords = loaded.boundaryPolygon && loaded.boundaryPolygon.length >= 3
            ? loaded.boundaryPolygon
            : geoJSONToLatLngs(loaded.boundary);
          setBoundary(coords);
          setViewMode('view');
        } else {
          setFarm(null);
          setBoundary([]);
          setViewMode('create');
        }
      } catch (err) {
        console.error('Error loading farm data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadFarmData();
  }, []);

  // Handle Save Farm
  const handleSaveFarm = async (farmData: FarmRecord) => {
    try {
      const saved = await saveFarm(farmData);
      setFarm(saved);
      setBoundary(saved.boundaryPolygon);
      setViewMode('view');
      setIsDrawing(false);
      setIsEditingBoundary(false);
      setSaveSuccessMsg('Farm saved successfully.');
      onFarmUpdated?.(saved);
      if (saved.farmerId) {
        try {
          localStorage.setItem(`farmgen_landmarks_completed_${saved.farmerId}`, 'true');
        } catch (_) {}
      }

      // Auto dismiss success message after 4s
      setTimeout(() => {
        setSaveSuccessMsg(null);
      }, 4000);
    } catch (err) {
      console.error('Error saving farm:', err);
    }
  };

  // Handle Delete Farm
  const handleConfirmDelete = async () => {
    try {
      await deleteFarm();
      setFarm(null);
      setBoundary([]);
      setViewMode('create');
      setIsDeleteModalOpen(false);
      setIsDrawing(false);
      setIsEditingBoundary(false);
      setSaveSuccessMsg('Farm profile has been removed.');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Error deleting farm:', err);
    }
  };

  // Handle Reset to Demo Farm
  const handleResetDemo = async () => {
    setIsLoading(true);
    try {
      const demo = await resetToDemoFarm();
      setFarm(demo);
      setBoundary(demo.boundaryPolygon);
      setViewMode('view');
      setIsDrawing(false);
      setIsEditingBoundary(false);
      setSaveSuccessMsg('Reset back to Green Valley Farm demo.');
      onFarmUpdated?.(demo);
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Error resetting demo farm:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Clear Boundary
  const handleClearBoundary = () => {
    if (window.confirm('Are you sure you want to clear the field boundary? You can draw a new one.')) {
      setBoundary([]);
      setIsEditingBoundary(false);
      if (viewMode === 'view') {
        setViewMode('edit');
      }
    }
  };

  return (
    <div id="my-farm-page-root" className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-6 h-6 text-emerald-600 shrink-0" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              My Farm
            </h1>
            {farm && (
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                {farm.name} ({farm.areaAcres} Ac)
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Define your field boundary to start personalized farm analysis.
          </p>
        </div>

        {/* Header Badges & Quick Action */}
        <div className="flex items-center gap-2 flex-wrap">
          {farm && viewMode === 'view' && (
            <button
              id="create-new-farm-header-btn"
              type="button"
              onClick={() => {
                setViewMode('create');
                setBoundary([]);
                setIsDrawing(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Farm</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-600 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Farm Backend & Cloud Synced</span>
          </div>
        </div>
      </div>

      {/* Save Success Banner */}
      {saveSuccessMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 text-sm font-semibold flex items-center justify-between shadow-xs animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-2xs"
              >
                View on Dashboard →
              </button>
            )}
            <button
              type="button"
              onClick={() => setSaveSuccessMsg(null)}
              className="text-emerald-700 hover:text-emerald-900 text-xs font-bold px-2 py-1 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Responsive Layout (Desktop ~65% Map, ~35% Details/Form) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Interactive Map (~65% width) */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-[500px] lg:min-h-[620px]">
          <FarmMap
            boundary={boundary}
            onBoundaryChange={(newB) => setBoundary(newB)}
            isDrawing={isDrawing}
            isEditing={isEditingBoundary}
            onStartDrawing={() => {
              setIsDrawing(true);
              setIsEditingBoundary(false);
              if (viewMode === 'view') {
                setViewMode('edit');
              }
            }}
            onFinishDrawing={() => {
              setIsDrawing(false);
            }}
            onCancelDrawing={() => {
              setIsDrawing(false);
              // Restore boundary from saved farm if canceling
              if (farm) {
                setBoundary(farm.boundaryPolygon);
              }
            }}
            onStartEditing={() => {
              setIsEditingBoundary(true);
              setIsDrawing(false);
            }}
            onFinishEditing={async () => {
              setIsEditingBoundary(false);
              if (farm && boundary.length >= 3) {
                const areaM2 = calculateGeodesicArea(boundary);
                const { acres, hectares } = convertArea(areaM2);
                const center = calculatePolygonCenter(boundary);
                const geoJSON = latLngsToGeoJSON(boundary);

                const updatedFarm: FarmRecord = {
                  ...farm,
                  boundary: geoJSON,
                  boundaryPolygon: boundary,
                  coordinates: center,
                  areaAcres: acres,
                  areaHectares: hectares,
                  updatedAt: new Date().toISOString(),
                };
                await handleSaveFarm(updatedFarm);
                setSaveSuccessMsg(`Field boundary updated (${acres} acres).`);
              }
            }}
            onClearBoundary={handleClearBoundary}
            onLocationSelect={(name, coords) => {
              setLocationOverride(name);
            }}
          />
        </div>

        {/* Right Column: Form, Summary or Empty State (~35% width) */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col h-full min-w-0">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 flex flex-col items-center justify-center text-center space-y-3 min-h-[400px]">
              <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium text-slate-500">Loading farm profile...</p>
            </div>
          ) : viewMode === 'view' && farm ? (
            <SavedFarmSummary
              farm={farm}
              onEditDetails={() => setViewMode('edit')}
              onEditBoundary={() => {
                setIsEditingBoundary(true);
              }}
              onDeleteFarm={() => setIsDeleteModalOpen(true)}
              onResetDemo={handleResetDemo}
            />
          ) : viewMode === 'edit' && farm ? (
            <FarmForm
              initialData={farm}
              boundary={boundary}
              onSave={handleSaveFarm}
              onCancel={() => {
                setViewMode('view');
                setIsDrawing(false);
                setIsEditingBoundary(false);
                setBoundary(farm.boundaryPolygon);
              }}
              onStartDrawing={() => {
                setIsDrawing(true);
              }}
              locationNameOverride={locationOverride}
            />
          ) : (
            /* Create New Farm / Empty State Form */
            <div className="space-y-4">
              {!farm && boundary.length < 3 && (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 text-center space-y-2">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 flex items-center justify-center text-emerald-700 mx-auto">
                    <Sprout className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-emerald-950">
                    Add your first farm
                  </h3>
                  <p className="text-xs text-emerald-800 max-w-xs mx-auto leading-relaxed">
                    Draw your field boundary on the map to start FarmGen analysis.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsDrawing(true)}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Draw Field</span>
                  </button>
                </div>
              )}

              <FarmForm
                initialData={null}
                boundary={boundary}
                onSave={handleSaveFarm}
                onCancel={
                  farm
                    ? () => {
                        setViewMode('view');
                        setBoundary(farm.boundaryPolygon);
                      }
                    : undefined
                }
                onStartDrawing={() => {
                  setIsDrawing(true);
                }}
                locationNameOverride={locationOverride}
              />
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        farmName={farm?.name || 'Farm'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteModalOpen(false)}
      />
    </div>
  );
};
