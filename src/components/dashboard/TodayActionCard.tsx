import React from 'react';
import { Sparkles, ArrowRight, MessageSquareCode, ShieldAlert, CheckCircle2, Bot, Cpu, Sprout, CloudSun, Droplets } from 'lucide-react';
import { FarmActionRecommendation } from '../../types/farm';

interface TodayActionCardProps {
  action: FarmActionRecommendation;
  onNavigate: (route: string) => void;
}

export const TodayActionCard: React.FC<TodayActionCardProps> = ({ action, onNavigate }) => {
  return (
    <section
      id="today-farm-action-section"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950 text-white p-6 sm:p-7 shadow-lg border border-emerald-800/40"
    >
      {/* Subtle ambient agricultural background pattern */}
      <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/3 -mb-10 w-48 h-48 rounded-full bg-teal-500/10 blur-2xl pointer-events-none" />

      <div className="relative z-10">
        {/* Top Header Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-800/50">
          <div className="flex items-center gap-2.5">
            {action.aiStatus === 'REAL_GEMINI' ? (
              <Bot className="w-7 h-7 text-emerald-300 shrink-0" />
            ) : (
              <Cpu className="w-7 h-7 text-slate-300 shrink-0" />
            )}
            <div>
              <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Today's Farm Action
              </h3>
              <span className="text-[11px] text-emerald-300/80 font-medium">
                {action.aiStatus === 'REAL_GEMINI' ? 'Synthesized via Gemini AI' : 'Agronomic rule-based advisory'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-xs border ${
              action.aiStatus === 'REAL_GEMINI'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                : 'bg-slate-800/80 text-slate-300 border-slate-700'
            }`}>
              {action.aiStatus === 'REAL_GEMINI' ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
                  Gemini AI Engine
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  Deterministic Rule Engine
                </>
              )}
            </span>
          </div>
        </div>

        {/* Core Recommendation & Rationales */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Main Action Text */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <span className="text-xs uppercase font-bold tracking-wider text-emerald-400">
                Recommended Decision
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5 flex items-center gap-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                <span>{action.primaryAction}</span>
              </div>
            </div>

            <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed font-normal bg-emerald-900/40 p-4 rounded-xl border border-emerald-700/30">
              {action.reason}
            </p>

            {/* Scientific Caveat notice */}
            <div className="flex items-start gap-2 text-[11px] text-emerald-300/70 pt-1">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400/80" />
              <span>
                FarmGen is a decision-support tool. Always corroborate AI suggestions with physical field inspections and soil checks.
              </span>
            </div>
          </div>

          {/* Evidence Triad Panel */}
          <div className="lg:col-span-5 bg-black/25 rounded-xl border border-emerald-700/40 p-4 sm:p-5">
            <span className="text-xs font-semibold text-emerald-300 uppercase tracking-wider block mb-3">
              Supporting Evidence Data
            </span>

            <div className="space-y-3">
              {/* Evidence 1 */}
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/40">
                <div className="flex items-center gap-2.5">
                  <Sprout className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs text-slate-300">Crop Health Index</div>
                    <div className="text-[11px] text-emerald-400 font-medium">Vegetation vigor stable</div>
                  </div>
                </div>
                <span className="text-base font-bold text-white bg-emerald-800/60 px-2.5 py-1 rounded-md">
                  {action.evidence.cropHealth}
                </span>
              </div>

              {/* Evidence 2 */}
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/40">
                <div className="flex items-center gap-2.5">
                  <CloudSun className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs text-slate-300">Rainfall Probability</div>
                    <div className="text-[11px] text-emerald-400 font-medium">Expected in &lt;24 hours</div>
                  </div>
                </div>
                <span className="text-base font-bold text-cyan-300 bg-cyan-950/60 px-2.5 py-1 rounded-md border border-cyan-800/50">
                  {action.evidence.rainForecast}
                </span>
              </div>

              {/* Evidence 3 */}
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/40">
                <div className="flex items-center gap-2.5">
                  <Droplets className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs text-slate-300">Estimated Water Stress</div>
                    <div className="text-[11px] text-emerald-400 font-medium">Canopy reflectance model</div>
                  </div>
                </div>
                <span className="text-base font-bold text-amber-300 bg-amber-950/60 px-2.5 py-1 rounded-md border border-amber-800/50">
                  {action.evidence.waterStress}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 pt-5 border-t border-emerald-800/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            id="view-irrigation-details-btn"
            type="button"
            onClick={() => onNavigate(action.primaryButtonRoute)}
            className="px-5 py-2.5 rounded-xl font-semibold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 active:scale-[0.99]"
          >
            <span>{action.primaryButtonText}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            id="ask-ai-advisor-btn"
            type="button"
            onClick={() => onNavigate(action.secondaryButtonRoute)}
            className="px-5 py-2.5 rounded-xl font-semibold text-sm bg-white/10 hover:bg-white/20 text-white border border-white/20 transition flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            <MessageSquareCode className="w-4 h-4 text-emerald-300" />
            <span>{action.secondaryButtonText}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
