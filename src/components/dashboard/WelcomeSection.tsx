import React from 'react';
import { MapPin, Calendar, Layers, Droplet, AlertTriangle, CheckCircle, RefreshCw, Sprout } from 'lucide-react';
import { FarmProfile, CentralFarmState } from '../../types/farm';

interface WelcomeSectionProps {
  farm: FarmProfile;
  centralState?: CentralFarmState | null;
  farmList?: Array<{ farm_id?: string; id?: string; farm_name?: string; name?: string; crop_name?: string; crop?: string; crop_status?: string }>;
  onSwitchFarm?: (farmId: string) => void;
  isSwitching?: boolean;
}

export const WelcomeSection: React.FC<WelcomeSectionProps> = ({
  farm,
  centralState,
  farmList = [],
  onSwitchFarm,
  isSwitching = false,
}) => {
  const cropStatus = centralState?.crop_status || 'PLANTED';
  const warnings = centralState?.warnings || [];

  const getStatusBadge = () => {
    switch (cropStatus) {
      case 'NOT_PLANTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
            Fallow / Not Planted
          </span>
        );
      case 'HARVESTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
            <CheckCircle className="w-3 h-3 text-indigo-600" />
            Harvest Completed
          </span>
        );
      case 'PLANTED':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            Actively Cultivated
          </span>
        );
    }
  };

  return (
    <section
      id="dashboard-welcome-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        {/* Left: Greeting, Status & Farm Selector */}
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Good Morning, Farmer
            </h2>
            {getStatusBadge()}
          </div>
          <p className="text-sm sm:text-base text-slate-600 mt-1 max-w-2xl font-normal">
            Here is your farm overview and today's recommended actions.
          </p>

          {/* Farm Switcher if multiple farms registered in backend */}
          {farmList && farmList.length > 1 && onSwitchFarm && (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Switch Plot:</span>
              <select
                id="farm-select-dropdown"
                value={centralState?.farm_id || farm.id}
                disabled={isSwitching}
                onChange={(e) => onSwitchFarm(e.target.value)}
                className="text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 cursor-pointer focus:ring-2 focus:ring-emerald-500 focus:outline-hidden disabled:opacity-50"
              >
                {farmList.map((f) => {
                  const fid = f.farm_id || f.id || '';
                  const fname = f.farm_name || f.name || fid;
                  const fcrop = f.crop_name || f.crop || 'Fallow';
                  const fstatus = f.crop_status ? ` (${f.crop_status})` : '';
                  return (
                    <option key={fid} value={fid}>
                      {fname} • {fcrop} {fstatus}
                    </option>
                  );
                })}
              </select>
              {isSwitching && (
                <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
              )}
            </div>
          )}
        </div>

        {/* Right: Compact Farm Key Information Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8FAF8] p-3.5 rounded-xl border border-emerald-100/80">
          {/* Farm Name & Location */}
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Farm & Location
            </span>
            <span className="text-sm font-bold text-slate-900 truncate mt-0.5" title={centralState?.farm_name || farm.name}>
              {centralState?.farm_name || farm.name}
            </span>
            <span className="text-xs text-emerald-800 flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              {centralState?.location || farm.location}
            </span>
          </div>

          {/* Primary Crop */}
          <div className="flex flex-col border-l border-slate-200/60 pl-3">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Active Crop
            </span>
            <span className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-1">
              <Sprout className="w-3.5 h-3.5 text-emerald-600 inline shrink-0" />
              {cropStatus === 'NOT_PLANTED' ? 'Fallow Land' : (centralState?.crop_name || farm.crop || 'None')}
            </span>
            <span className="text-xs text-slate-500 truncate">
              {cropStatus === 'NOT_PLANTED'
                ? 'Ready for Sowing'
                : (centralState?.variety || farm.cropVariety || centralState?.growth_stage || 'Hybrid')}
            </span>
          </div>

          {/* Farm Area */}
          <div className="flex flex-col border-l border-slate-200/60 pl-3">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Farm Area
            </span>
            <span className="text-sm font-bold text-emerald-800 mt-0.5">
              {centralState?.area_acres ?? farm.areaAcres} acres
            </span>
            <span className="text-xs text-slate-500 flex items-center gap-1 truncate">
              <Layers className="w-3 h-3 shrink-0" />
              {centralState?.soil_type || farm.soilType}
            </span>
          </div>

          {/* Sowing & Irrigation */}
          <div className="flex flex-col border-l border-slate-200/60 pl-3">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Cultivation
            </span>
            <span className="text-xs font-semibold text-slate-800 mt-0.5 flex items-center gap-1 truncate">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              {cropStatus === 'NOT_PLANTED'
                ? 'Not Sown'
                : `Sown ${centralState?.sowing_date || farm.sowingDate}`}
            </span>
            <span className="text-xs text-slate-500 flex items-center gap-1 truncate">
              <Droplet className="w-3 h-3 text-cyan-600 shrink-0" />
              {centralState?.irrigation_method || farm.irrigationType}
            </span>
          </div>
        </div>
      </div>

      {/* Warnings & Diagnostics Banner */}
      {warnings && warnings.length > 0 && (
        <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-950">Agronomic Notice:</p>
            {warnings.map((w, idx) => (
              <p key={idx} className="text-amber-800">{w}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

