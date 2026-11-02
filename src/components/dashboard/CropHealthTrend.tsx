import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { Sprout, TrendingUp, Info } from 'lucide-react';
import { CropHealthTrendData } from '../../types/farm';

interface CropHealthTrendProps {
  data: CropHealthTrendData;
  onNavigate?: (route: string) => void;
}

export const CropHealthTrend: React.FC<CropHealthTrendProps> = ({ data, onNavigate }) => {
  const chartData = data.history.map((item) => ({
    name: item.date,
    formattedDate: item.formattedDate,
    ndvi: item.ndvi,
    status: item.status,
  }));

  return (
    <section
      id="crop-health-trend-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Sprout className="w-5 h-5 text-emerald-600 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Crop Health Trend
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{data.label} (NDVI Multi-Temporal Analysis)</p>
          </div>

          <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            {data.source}
          </span>
        </div>

        {/* Highlight Score Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-4 p-3.5 rounded-xl bg-[#F8FAF8] border border-emerald-100/70">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">
              Current Index
            </span>
            <div className="text-2xl font-extrabold text-emerald-900 mt-0.5 flex items-baseline gap-1.5">
              {data.currentNdvi.toFixed(2)}
              <span className="text-xs font-semibold text-emerald-700">/ 1.00</span>
            </div>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">
              Status Evaluation
            </span>
            <div className="text-sm font-bold text-emerald-800 mt-1 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{data.statusText}</span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">
              7-Pass Delta
            </span>
            <div className="text-xs font-semibold text-emerald-800 mt-1 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>{data.trendPercentage}</span>
            </div>
          </div>
        </div>

        {/* NDVI Line Chart */}
        <div className="h-48 w-full mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b', fontSize: 11 }}
              />
              <YAxis
                domain={[0.4, 0.8]}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const d = payload[0].payload;
                    return (
                      <div className="bg-slate-900 text-white text-xs p-2.5 rounded-xl shadow-lg border border-slate-800 space-y-1">
                        <p className="font-bold text-slate-200">{d.formattedDate}</p>
                        <p className="text-emerald-400 font-extrabold text-sm">NDVI: {d.ndvi}</p>
                        <p className="text-slate-400 text-[10px]">Vegetation Status: {d.status}</p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              {/* Healthy threshold reference line */}
              <ReferenceLine
                y={0.65}
                stroke="#10b981"
                strokeDasharray="3 3"
                label={{ value: 'Healthy Threshold (0.65)', fill: '#10b981', fontSize: 9 }}
              />
              <Line
                type="monotone"
                dataKey="ndvi"
                stroke="#15803d"
                strokeWidth={3}
                dot={{ r: 4, fill: '#15803d', strokeWidth: 2, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Scientific Accuracy Disclaimer */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <p className="leading-normal">
          NDVI reflects chlorophyll density and canopy vigor. It is an indicator of vegetative health and does not constitute a direct measurement of final crop yield.
        </p>
      </div>
    </section>
  );
};
