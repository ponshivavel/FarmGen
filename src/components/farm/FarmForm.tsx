import React, { useState, useEffect } from 'react';
import {
  Save,
  AlertCircle,
  Pencil,
  Sparkles,
  Layers,
  Calendar,
  Droplets,
  Sprout,
  CheckCircle2,
  X,
} from 'lucide-react';
import { FarmRecord } from '../../types/farm';
import {
  CROP_OPTIONS,
  SOIL_OPTIONS,
  IRRIGATION_OPTIONS,
} from '../../config/constants';
import { calculateGeodesicArea, convertArea, latLngsToGeoJSON, calculatePolygonCenter } from '../../utils/geoUtils';

interface FarmFormProps {
  initialData?: FarmRecord | null;
  boundary: [number, number][];
  onSave: (farm: FarmRecord) => void;
  onCancel?: () => void;
  onStartDrawing: () => void;
  locationNameOverride?: string;
}

export const FarmForm: React.FC<FarmFormProps> = ({
  initialData,
  boundary,
  onSave,
  onCancel,
  onStartDrawing,
  locationNameOverride,
}) => {
  const [name, setName] = useState(initialData?.name || '');
  const [locationName, setLocationName] = useState(initialData?.location || initialData?.locationName || 'Karur, Tamil Nadu');
  const [crop, setCrop] = useState(initialData?.crop || 'Tomato');
  const [cropVariety, setCropVariety] = useState(initialData?.variety || initialData?.cropVariety || '');
  const [soilType, setSoilType] = useState(initialData?.soilType || 'Red Soil');
  const [sowingDate, setSowingDate] = useState(initialData?.sowingDate || '2026-07-15');
  const [irrigationMethod, setIrrigationMethod] = useState(initialData?.irrigationType || initialData?.irrigationMethod || 'Drip');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync state when initialData changes
  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setLocationName(initialData.location || initialData.locationName || 'Karur, Tamil Nadu');
      setCrop(initialData.crop || 'Tomato');
      setCropVariety(initialData.variety || initialData.cropVariety || '');
      setSoilType(initialData.soilType || 'Red Soil');
      setSowingDate(initialData.sowingDate || '2026-07-15');
      setIrrigationMethod(initialData.irrigationType || initialData.irrigationMethod || 'Drip');
    }
  }, [initialData]);

  // Update location if locationNameOverride changes
  useEffect(() => {
    if (locationNameOverride) {
      setLocationName(locationNameOverride);
    }
  }, [locationNameOverride]);

  // Calculate live area from boundary
  const areaM2 = calculateGeodesicArea(boundary);
  const { acres, hectares } = convertArea(areaM2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: { [key: string]: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Farm name cannot be empty.';
    }

    if (!crop.trim()) {
      newErrors.crop = 'Crop name cannot be empty.';
    }

    if (!boundary || boundary.length < 3) {
      newErrors.boundary = 'Farm boundary must contain a valid polygon (at least 3 vertices).';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const center = calculatePolygonCenter(boundary);
    const geoJSON = latLngsToGeoJSON(boundary);

    const locClean = locationName.trim() || 'Karur, Tamil Nadu';
    const locParts = locClean.split(',');
    const distClean = locParts[0]?.trim() || 'Karur';
    const stateClean = locParts[1]?.trim() || 'Tamil Nadu';

    const farmToSave: FarmRecord = {
      id: initialData?.id || `farm-${Date.now()}`,
      farmerId: initialData?.farmerId || initialData?.farmer_id,
      farmer_id: initialData?.farmerId || initialData?.farmer_id,
      name: name.trim(),
      location: locClean,
      locationName: locClean,
      district: distClean,
      state: stateClean,
      crop: crop.trim(),
      cropVariety: cropVariety.trim() || undefined,
      variety: cropVariety.trim() || undefined,
      soilType: soilType || 'Red Soil',
      sowingDate: sowingDate || new Date().toISOString().split('T')[0],
      irrigationMethod: irrigationMethod || 'Drip',
      irrigationType: irrigationMethod || 'Drip',
      areaAcres: acres,
      areaHectares: hectares,
      boundary: geoJSON,
      boundaryPolygon: boundary,
      coordinates: center,
      createdAt: initialData?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemo: false,
    };

    setTimeout(() => {
      onSave(farmToSave);
      setIsSubmitting(false);
    }, 120);
  };

  return (
    <div id="farm-form-container" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col h-full">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <span>{initialData ? '✏️ Edit Farm Profile' : '🌾 Farm Details'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure your crop, soil, and management setup.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 flex-1 flex flex-col justify-between">
        <div className="space-y-4">
          {/* General Form Error Notice */}
          {Object.keys(errors).length > 0 && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Please fix the following:</div>
                <ul className="list-disc list-inside space-y-0.5 text-rose-700">
                  {Object.values(errors).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Farm Name (Required) */}
          <div>
            <label htmlFor="farm-name-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Farm Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="farm-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) {
                  setErrors((prev) => ({ ...prev, name: '' }));
                }
              }}
              placeholder="e.g. Green Valley Farm"
              className={`w-full px-3.5 py-2.5 text-sm rounded-xl border transition-all placeholder:text-slate-400 focus:outline-none ${
                errors.name
                  ? 'border-rose-300 bg-rose-50/40 text-rose-900 focus:ring-2 focus:ring-rose-200'
                  : 'border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
              }`}
            />
          </div>

          {/* Location / District */}
          <div>
            <label htmlFor="farm-location-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Location / Region
            </label>
            <input
              id="farm-location-input"
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g. Karur, Tamil Nadu"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all placeholder:text-slate-400"
            />
          </div>

          {/* Field Area Badge (Read-only calculated) */}
          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                Field Area (Auto-Calculated)
              </div>
              <div className="text-xs text-emerald-600">
                Calculated from map boundary coordinates
              </div>
            </div>
            <div className="text-right">
              {boundary.length >= 3 ? (
                <div>
                  <span className="text-base font-extrabold text-emerald-900">
                    {acres} acres
                  </span>
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {hectares} hectares
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onStartDrawing}
                  className="px-2.5 py-1 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors"
                >
                  ✏️ Draw on Map
                </button>
              )}
            </div>
          </div>

          {/* Boundary Error Alert if missing */}
          {errors.boundary && (
            <p className="text-xs text-rose-600 font-medium flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {errors.boundary}
            </p>
          )}

          {/* Crop & Crop Variety Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Crop Input (Required) */}
            <div>
              <label htmlFor="farm-crop-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Crop Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="farm-crop-input"
                type="text"
                list="farm-crop-suggestions"
                value={crop}
                onChange={(e) => {
                  setCrop(e.target.value);
                  if (errors.crop) {
                    setErrors((prev) => ({ ...prev, crop: '' }));
                  }
                }}
                placeholder="e.g. Tomato"
                className={`w-full px-3.5 py-2.5 text-sm rounded-xl border transition-all focus:outline-none bg-slate-50 focus:bg-white text-slate-800 ${
                  errors.crop
                    ? 'border-rose-300 focus:ring-2 focus:ring-rose-200'
                    : 'border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
                }`}
              />
              <datalist id="farm-crop-suggestions">
                {CROP_OPTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            {/* Crop Variety */}
            <div>
              <label htmlFor="farm-crop-variety" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Crop Variety (Optional)
              </label>
              <input
                id="farm-crop-variety"
                type="text"
                value={cropVariety}
                onChange={(e) => setCropVariety(e.target.value)}
                placeholder="e.g. Arka Rakshak"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Soil Type & Irrigation Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Soil Type */}
            <div>
              <label htmlFor="farm-soil-type" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Soil Type
              </label>
              <select
                id="farm-soil-type"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all"
              >
                {SOIL_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Irrigation Method */}
            <div>
              <label htmlFor="farm-irrigation-method" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Irrigation Method
              </label>
              <select
                id="farm-irrigation-method"
                value={irrigationMethod}
                onChange={(e) => setIrrigationMethod(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all"
              >
                {IRRIGATION_OPTIONS.map((irr) => (
                  <option key={irr} value={irr}>
                    {irr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sowing Date */}
          <div>
            <label htmlFor="farm-sowing-date" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Sowing Date
            </label>
            <div className="relative">
              <input
                id="farm-sowing-date"
                type="date"
                value={sowingDate}
                onChange={(e) => setSowingDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all"
              />
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-5 border-t border-slate-100 flex items-center gap-3">
          <button
            id="save-farm-submit-btn"
            type="submit"
            disabled={isSubmitting}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50 hover:scale-[1.01]"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? 'Saving Farm...' : '💾 Save Farm'}</span>
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-sm transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
