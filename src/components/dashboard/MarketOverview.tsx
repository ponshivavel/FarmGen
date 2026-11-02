import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, Clock, Info, ShieldCheck, AlertCircle, Building2, HelpCircle } from 'lucide-react';
import { MarketOverviewData } from '../../types/farm';

interface MarketOverviewProps {
  data: MarketOverviewData;
  onNavigate?: (route: string) => void;
}

export const MarketOverview: React.FC<MarketOverviewProps> = ({ data, onNavigate }) => {
  const chartData = (data.priceTrend || []).map((item) => ({
    name: item.day,
    date: item.date,
    price: item.price,
    formattedPrice: item.formattedPrice,
  }));

  const prices = chartData.map((d) => d.price).filter((p) => typeof p === 'number' && !isNaN(p));
  const minPrice = prices.length > 0 ? Math.floor(Math.min(...prices) * 0.95) : 0;
  const maxPrice = prices.length > 0 ? Math.ceil(Math.max(...prices) * 1.05) : 1000;

  // Decision badge styling
  const getDecisionBadge = () => {
    const dec = data.decision || data.recommendationBadge;
    switch (dec) {
      case 'SELL_NOW':
      case 'SELL':
        return {
          bg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          dotColor: 'bg-emerald-500',
          label: 'SELL NOW',
          icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />,
        };
      case 'HOLD':
        return {
          bg: 'bg-blue-100 text-blue-900 border-blue-300',
          dotColor: 'bg-blue-500',
          label: 'HOLD / WAIT',
          icon: <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />,
        };
      case 'MONITOR':
        return {
          bg: 'bg-amber-100 text-amber-900 border-amber-300',
          dotColor: 'bg-amber-500',
          label: 'MONITOR',
          icon: <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />,
        };
      default:
        return {
          bg: 'bg-slate-100 text-slate-700 border-slate-300',
          dotColor: 'bg-slate-400',
          label: 'INSUFFICIENT DATA',
          icon: <HelpCircle className="w-3.5 h-3.5 text-slate-500" />,
        };
    }
  };

  const badge = getDecisionBadge();
  const hasValidPrice = data.currentPrice > 0 && chartData.length > 0;
  const isNoData = data.dataStatus === 'NO_DATA' || data.apiStatus === 'MARKET_API_KEY_MISSING' || !hasValidPrice;

  return (
    <section
      id="market-overview-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <TrendingUp className="w-5 h-5 text-emerald-600 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Market Overview</h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  data.isDemo
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : isNoData
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {data.statusLabel || (data.isDemo ? 'Demo Mode' : 'Live Data')}
              </span>
              {data.confidence && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  Confidence: {data.confidence}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {data.commodity} Mandi rates in {data.market} APMC Market
            </p>
          </div>

          {/* Decision badge */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Decision:</span>
            <span
              id="market-recommendation-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border shadow-2xs ${badge.bg}`}
            >
              <span className={`w-2 h-2 rounded-full ${badge.dotColor}`} />
              <span>{badge.label}</span>
            </span>
          </div>
        </div>

        {/* Highlight Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          {/* Current Rate */}
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">
              Current Price
            </span>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
              {hasValidPrice ? (
                <>
                  ₹{data.currentPrice.toLocaleString('en-IN')}
                  <span className="text-xs font-normal text-slate-500 ml-1">{data.unit}</span>
                </>
              ) : (
                <span className="text-base font-semibold text-slate-400">No Data</span>
              )}
            </div>
          </div>

          {/* 7-Day Trend */}
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">7-Day Change</span>
            {data.sevenDayChange ? (
              <div
                className={`text-sm font-bold mt-1 flex items-center gap-1 ${
                  data.sevenDayChange.direction === 'up'
                    ? 'text-emerald-800'
                    : data.sevenDayChange.direction === 'down'
                    ? 'text-rose-700'
                    : 'text-slate-700'
                }`}
              >
                {data.sevenDayChange.direction === 'up' && <TrendingUp className="w-4 h-4 text-emerald-700" />}
                {data.sevenDayChange.direction === 'down' && <TrendingDown className="w-4 h-4 text-rose-600" />}
                {data.sevenDayChange.direction === 'neutral' && <Minus className="w-4 h-4 text-slate-500" />}
                <span>{data.sevenDayChange.formatted}</span>
                <span className="text-[10px] text-slate-500 uppercase font-normal ml-0.5">
                  ({data.trendStatus || 'STABLE'})
                </span>
              </div>
            ) : (
              <div className="text-xs text-slate-400 mt-1">Insufficient data</div>
            )}
          </div>

          {/* Market */}
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Market</span>
            <div className="text-xs font-medium text-slate-800 mt-1 flex items-center gap-1 truncate">
              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{data.market}</span>
            </div>
          </div>

          {/* Data Source & Timestamp */}
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Data Source</span>
            <div className="text-xs font-medium text-slate-700 mt-1 truncate">
              {data.dataSourceLabel || 'Government Mandi Data'}
            </div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{data.updatedDate}</span>
            </div>
          </div>
        </div>

        {/* Chart or No Data Notice */}
        {isNoData ? (
          <div className="h-44 w-full mt-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center p-4 text-center">
            <AlertCircle className="w-6 h-6 text-amber-600 mb-1.5" />
            <h4 className="text-xs font-bold text-slate-800">
              {data.apiStatus === 'MARKET_API_KEY_MISSING'
                ? 'Server API Key Required for Live Mandi Data'
                : data.apiStatus === 'CROP_REQUIRED'
                ? 'Crop Information Required'
                : 'No Mandi Records Found'}
            </h4>
            <p className="text-[11px] text-slate-500 max-w-sm mt-1">
              {data.decisionExplanation ||
                'To view real-time Agmarknet wholesale rates, set DATA_GOV_API_KEY on the backend, or explore simulated demo data.'}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('/market')}
                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-medium shadow-2xs transition"
              >
                Open Market Intelligence
              </button>
            </div>
          </div>
        ) : (
          <div className="h-44 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <YAxis
                  domain={[minPrice, maxPrice]}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  unit="₹"
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white text-xs p-2.5 rounded-xl shadow-lg border border-slate-800 space-y-1">
                          <p className="font-bold text-slate-200">
                            {d.name} ({d.date})
                          </p>
                          <p className="text-emerald-400 font-extrabold text-sm">{d.formattedPrice} / qtl</p>
                          <p className="text-slate-400 text-[10px]">{data.market} APMC Wholesale Rate</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="price"
                  stroke={data.sevenDayChange?.direction === 'down' ? '#e11d48' : '#059669'}
                  strokeWidth={3}
                  dot={{
                    r: 4,
                    fill: data.sevenDayChange?.direction === 'down' ? '#e11d48' : '#059669',
                    strokeWidth: 2,
                    stroke: '#ffffff',
                  }}
                  activeDot={{
                    r: 6,
                    fill: data.sevenDayChange?.direction === 'down' ? '#f43f5e' : '#10b981',
                    stroke: '#ffffff',
                    strokeWidth: 2,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Market Comparison Row if available */}
        {data.comparison && data.comparison.totalMarketsFound && data.comparison.totalMarketsFound > 1 && (
          <div className="mt-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/60 flex items-center justify-between text-xs">
            <span className="text-emerald-900 font-medium">
              Regional High: <strong>{data.comparison.bestMarket}</strong> (₹{data.comparison.bestModalPrice?.toLocaleString('en-IN')}/qtl)
            </span>
            <span className="text-[11px] text-emerald-700">
              {data.comparison.totalMarketsFound} markets compared
            </span>
          </div>
        )}
      </div>

      {/* Footer Notice & Caveats */}
      <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
        <div className="flex items-start gap-2 text-xs text-slate-500">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-normal">
            <strong className="text-slate-700">Advisory:</strong> {data.disclaimer}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-slate-400">
            Source: {data.dataSourceLabel || 'Government Mandi Portal'}
          </span>
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('/market')}
            className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 transition underline underline-offset-2"
          >
            Explore Market Intelligence →
          </button>
        </div>
      </div>
    </section>
  );
};
