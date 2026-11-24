import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertCircle,
  Building2,
  HelpCircle,
  Sparkles,
  ArrowRight,
  Sliders,
  CheckCircle2,
  Info,
  Users,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { FarmRecord } from '../../types/farm';

interface MarketPageProps {
  currentFarm: FarmRecord;
  onNavigate?: (route: string) => void;
}

const COMMON_CROPS = [
  'Tomato',
  'Sugarcane',
  'Maize',
  'Rice',
  'Cotton',
  'Chilli',
  'Groundnut',
  'Onion',
  'Potato',
  'Banana',
];

export const MarketPage: React.FC<MarketPageProps> = ({ currentFarm, onNavigate }) => {
  const [selectedCrop, setSelectedCrop] = useState<string>(currentFarm.crop || 'Tomato');
  const [selectedState, setSelectedState] = useState<string>(currentFarm.state || 'Tamil Nadu');
  const [selectedDistrict, setSelectedDistrict] = useState<string>(currentFarm.district || 'Karur');
  const [selectedMarket, setSelectedMarket] = useState<string>(
    currentFarm.locationName ? currentFarm.locationName.split(',')[0].trim() : 'Karur'
  );
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [marketData, setMarketData] = useState<any>(null);
  const [referenceRates, setReferenceRates] = useState<any[]>([]);
  const [buyerDemands, setBuyerDemands] = useState<any[]>([]);
  const [loadingDemands, setLoadingDemands] = useState<boolean>(false);

  const fetchMarketIntelligence = async (force = false) => {
    if (!selectedCrop.trim()) {
      setError('Please select or specify a crop.');
      return;
    }

    setLoading(true);
    setError(null);

    const query = new URLSearchParams({
      crop: selectedCrop.trim(),
      state: selectedState,
      district: selectedDistrict,
      market: selectedMarket,
      days: '7',
      limit: '50',
    });

    if (demoMode) {
      query.set('demo', 'true');
    }
    if (force) {
      query.set('forceRefresh', 'true');
    }

    try {
      const res = await fetch(`/api/market/prices?${query.toString()}`);
      if (!res.ok) {
        throw new Error(`HTTP error ${res.status}: ${res.statusText}`);
      }
      const data = await res.json();
      setMarketData(data);
    } catch (err: any) {
      console.error('Market fetch error:', err);
      setError(err.message || 'Failed to fetch market data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchSupplementaryMarketData = async () => {
    setLoadingDemands(true);
    try {
      // 1. Fetch admin-published reference prices from backend
      const refRes = await fetch(`/api/market/reference-rates?crop=${encodeURIComponent(selectedCrop.trim())}&market=${encodeURIComponent(selectedMarket.trim())}`);
      if (refRes.ok) {
        const refData = await refRes.json();
        setReferenceRates(Array.isArray(refData) ? refData : []);
      }

      // 2. Fetch authenticated matching buyer demands
      const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('farmgen_auth_token') : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const demandRes = await fetch(`/api/market/buyer-demands?crop=${encodeURIComponent(selectedCrop.trim())}&district=${encodeURIComponent(selectedDistrict.trim())}`, { headers });
      if (demandRes.ok) {
        const demandData = await demandRes.json();
        setBuyerDemands(demandData.demands || []);
      }
    } catch (err) {
      console.warn('Error fetching supplementary market rates/demands:', err);
    } finally {
      setLoadingDemands(false);
    }
  };

  useEffect(() => {
    fetchMarketIntelligence(false);
    fetchSupplementaryMarketData();
  }, [selectedCrop, selectedState, selectedDistrict, selectedMarket, demoMode]);

  const rec = marketData?.recommendation;
  const trend = marketData?.trend;
  const comp = marketData?.comparison;
  const prices = marketData?.prices || [];

  // Chart data
  const chartData = prices.map((p: any, idx: number) => {
    let label = p.date;
    try {
      const parts = p.date.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      }
    } catch {
      label = p.date;
    }
    return {
      name: `Day ${idx + 1}`,
      date: label,
      rawDate: p.date,
      modalPrice: p.modalPrice,
      minPrice: p.minPrice,
      maxPrice: p.maxPrice,
      market: p.market,
    };
  });

  const allModalPrices = chartData.map((d: any) => d.modalPrice).filter((p: any) => typeof p === 'number' && !isNaN(p));
  const minChart = allModalPrices.length > 0 ? Math.floor(Math.min(...allModalPrices) * 0.94) : 2000;
  const maxChart = allModalPrices.length > 0 ? Math.ceil(Math.max(...allModalPrices) * 1.06) : 3200;

  const getDecisionTheme = (decision: string) => {
    switch (decision) {
      case 'SELL_NOW':
        return {
          bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-950',
          badgeBg: 'bg-emerald-600 text-white',
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
          title: 'SELL NOW',
          description:
            'Favorable selling window or downward price pressure detected. Consider marketing harvest-ready produce to secure current price levels.',
        };
      case 'HOLD':
        return {
          bg: 'bg-blue-500/10 border-blue-500/30 text-blue-950',
          badgeBg: 'bg-blue-600 text-white',
          icon: Clock,
          iconColor: 'text-blue-600',
          title: 'HOLD / WAIT',
          description:
            'Positive price momentum detected. If crop stage, storage life, and weather permit, holding may yield better price realization.',
        };
      case 'MONITOR':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-950',
          badgeBg: 'bg-amber-600 text-white',
          icon: AlertCircle,
          iconColor: 'text-amber-600',
          title: 'MONITOR',
          description:
            'Market is consolidating or prices are near plateau. Monitor local mandi arrivals and daily price updates closely.',
        };
      default:
        return {
          bg: 'bg-slate-500/10 border-slate-500/30 text-slate-950',
          badgeBg: 'bg-slate-600 text-white',
          icon: HelpCircle,
          iconColor: 'text-slate-600',
          title: 'INSUFFICIENT DATA',
          description:
            'Historical mandi price series is limited. Verify with nearby APMC market bulletin before making liquidation decisions.',
        };
    }
  };

  const currentTheme = getDecisionTheme(rec?.decision || 'MONITOR');
  const DecisionIcon = currentTheme.icon;

  return (
    <div id="market-page-container" className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Page Title & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <button
              onClick={() => onNavigate && onNavigate('/dashboard')}
              className="hover:text-emerald-800 transition"
            >
              Dashboard
            </button>
            <span>/</span>
            <span className="text-slate-800 font-semibold">Market Intelligence</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <TrendingUp className="w-7 h-7 text-emerald-600 inline shrink-0" />
            <span>Market Intelligence &amp; Selling Decisions</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Real-time APMC Mandi rates, 7-day modal price trend modeling, regional mandi arbitrage comparison, and rule-based agronomic selling recommendations.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span>Demo Mode</span>
          </label>

          <button
            type="button"
            onClick={() => fetchMarketIntelligence(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition shadow-2xs disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh Prices'}</span>
          </button>
        </div>
      </div>

      {/* Filter / Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Sliders className="w-4 h-4 text-emerald-700" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Mandi Query Parameters
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Crop */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Commodity / Crop
            </label>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            >
              {COMMON_CROPS.map((c) => (
                <option key={c} value={c}>
                  {c} {c === currentFarm.crop ? '(Current Farm Crop)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* State */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">State</label>
            <input
              type="text"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              placeholder="e.g., Tamil Nadu"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* District */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">District</label>
            <input
              type="text"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              placeholder="e.g., Karur"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* Market */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">APMC Market</label>
            <input
              type="text"
              value={selectedMarket}
              onChange={(e) => setSelectedMarket(e.target.value)}
              placeholder="e.g., Karur"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Error state if any */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary Selling Decision Banner */}
      {rec && (
        <div
          id="selling-decision-card"
          className={`rounded-2xl border p-5 sm:p-6 transition shadow-xs ${currentTheme.bg}`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/60">
            <div className="flex items-center gap-3">
              <DecisionIcon className={`w-8 h-8 shrink-0 ${currentTheme.iconColor}`} />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide ${currentTheme.badgeBg}`}>
                    {currentTheme.title}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                    Confidence: <strong>{rec.confidence}</strong>
                  </span>
                  {marketData?.isDemo && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900">
                      DEMO MODE
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-1">
                  Harvest Selling Advisory for {selectedCrop}
                </h2>
              </div>
            </div>

            {/* Quick summary metric */}
            <div className="flex items-center gap-4 bg-white px-4 py-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Current Modal Price
                </span>
                <span className="text-lg font-extrabold text-slate-900">
                  ₹{trend?.currentModalPrice?.toLocaleString('en-IN') || '—'}
                  <span className="text-xs font-normal text-slate-500 ml-1">/ qtl</span>
                </span>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">7-Day Delta</span>
                <span
                  className={`text-sm font-extrabold flex items-center gap-0.5 ${
                    (trend?.percentageChange || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {(trend?.percentageChange || 0) >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {trend?.percentageChange ? `${trend.percentageChange >= 0 ? '+' : ''}${trend.percentageChange}%` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Detailed Decision Explanation */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Agronomic &amp; Market Rationale:
              </h4>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                {rec.explanation}
              </p>
              {rec.reason && (
                <div className="p-2.5 rounded-lg bg-white/80 border border-slate-200/60 text-xs text-slate-600 flex items-start gap-2">
                  <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>{rec.reason}</span>
                </div>
              )}
            </div>

            {/* Decision Factors */}
            <div className="p-3.5 rounded-xl bg-white/90 border border-slate-200/80 space-y-2 text-xs">
              <span className="font-bold text-slate-800 block text-[11px] uppercase">
                Model Evaluation Signals:
              </span>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Price Trend:</span>
                <span className="font-bold text-slate-900">{trend?.trendStatus || 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">7-Day Mean Price:</span>
                <span className="font-bold text-slate-900">₹{trend?.averagePrice?.toLocaleString('en-IN') || '—'}/qtl</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">7-Day Peak:</span>
                <span className="font-bold text-slate-900">₹{trend?.maxPrice?.toLocaleString('en-IN') || '—'}/qtl</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Data Points:</span>
                <span className="font-bold text-slate-900">{trend?.historicalDataPoints || 0} Mandi Days</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Analysis Grid: Chart & Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Mandi Price Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  7-Day Mandi Price Trajectory (INR/Quintal)
                </h3>
                <p className="text-xs text-slate-500">
                  Daily wholesale arrival modal rates at {selectedMarket} APMC
                </p>
              </div>

              {trend && (
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                      trend.trendStatus === 'RISING'
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : trend.trendStatus === 'FALLING'
                        ? 'bg-rose-100 text-rose-900 border border-rose-300'
                        : 'bg-slate-100 text-slate-800 border border-slate-300'
                    }`}
                  >
                    {trend.trendStatus === 'RISING' && <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />}
                    {trend.trendStatus === 'FALLING' && <TrendingDown className="w-3.5 h-3.5 text-rose-600" />}
                    {trend.trendStatus === 'STABLE' && <Minus className="w-3.5 h-3.5 text-slate-600" />}
                    <span>{trend.trendStatus}</span>
                  </span>
                </div>
              )}
            </div>

            {/* Price Chart */}
            <div className="h-64 w-full mt-4">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <YAxis
                      domain={[minChart, maxChart]}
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
                            <div className="bg-slate-900 text-white text-xs p-3 rounded-xl shadow-lg border border-slate-800 space-y-1.5">
                              <p className="font-bold text-slate-200">{d.rawDate} ({d.date})</p>
                              <div className="space-y-0.5">
                                <p className="text-emerald-400 font-extrabold text-sm">
                                  Modal: ₹{d.modalPrice.toLocaleString('en-IN')} / qtl
                                </p>
                                {d.minPrice && (
                                  <p className="text-slate-300 text-[11px]">
                                    Range: ₹{d.minPrice.toLocaleString('en-IN')} - ₹{d.maxPrice.toLocaleString('en-IN')}
                                  </p>
                                )}
                              </div>
                              <p className="text-slate-400 text-[10px]">{d.market} Mandi</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Line
                      type="monotone"
                      name="Modal Price"
                      dataKey="modalPrice"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#059669', strokeWidth: 2, stroke: '#ffffff' }}
                      activeDot={{ r: 6, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <AlertCircle className="w-8 h-8 text-amber-500 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No Historical Records Found</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mt-1">
                    Try switching to Demo Mode or checking if the government API contains records for {selectedCrop} in {selectedDistrict}.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats Footer */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-center">
            <div className="p-2 rounded-lg bg-slate-50">
              <span className="text-[10px] font-semibold text-slate-500 uppercase block">7-Day Min</span>
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                ₹{trend?.minPrice?.toLocaleString('en-IN') || '—'}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50">
              <span className="text-[10px] font-semibold text-slate-500 uppercase block">7-Day Mean</span>
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                ₹{trend?.averagePrice?.toLocaleString('en-IN') || '—'}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50">
              <span className="text-[10px] font-semibold text-slate-500 uppercase block">7-Day Max</span>
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                ₹{trend?.maxPrice?.toLocaleString('en-IN') || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Regional Mandi Arbitrage Comparison */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">Regional Mandi Comparison</h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                {comp?.totalMarketsFound || 1} Mandis
              </span>
            </div>

            <p className="text-xs text-slate-500 mt-2">
              Cross-market price differences for {selectedCrop} in nearby trading centers.
            </p>

            {/* Highlights */}
            {comp && comp.bestMarket && (
              <div className="my-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                  Top Regional Price Realization
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-extrabold text-emerald-950">{comp.bestMarket} Mandi</span>
                  <span className="text-base font-extrabold text-emerald-800">
                    ₹{comp.bestModalPrice?.toLocaleString('en-IN')}/qtl
                  </span>
                </div>
                {comp.lowestMarket && comp.lowestMarket !== comp.bestMarket && (
                  <p className="text-[11px] text-emerald-700 pt-1">
                    Spread: +₹{(comp.bestModalPrice - comp.lowestModalPrice).toLocaleString('en-IN')} vs {comp.lowestMarket} (₹{comp.lowestModalPrice?.toLocaleString('en-IN')})
                  </p>
                )}
              </div>
            )}

            {/* Market list */}
            <div className="space-y-2 mt-3">
              {comp?.markets && comp.markets.length > 0 ? (
                comp.markets.slice(0, 5).map((m: any, idx: number) => {
                  const isTop = m.market === comp.bestMarket;
                  return (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between transition ${
                        isTop ? 'bg-emerald-50/50 border-emerald-200 font-semibold' : 'bg-slate-50 border-slate-200/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-900">{m.market}</span>
                          {isTop && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-600 text-white">
                              TOP
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">{m.district || selectedDistrict}</span>
                      </div>

                      <div className="text-right">
                        <span className="font-bold text-slate-900">
                          ₹{m.modalPrice?.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">{m.date}</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-6 text-xs text-slate-400">
                  No regional comparative mandis returned for current query.
                </div>
              )}
            </div>
          </div>

          {/* Transport note */}
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            <strong className="text-slate-700">Cost Advisory:</strong> Always deduct transport, loading, and market cess expenses before traveling to higher-paying mandis.
          </div>
        </div>
      </div>

      {/* Official Admin Reference Rates vs Live Market Rates */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-700 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                Official Admin-Managed Reference Rates
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Database Verified
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Authorized government &amp; departmental benchmark prices for {selectedCrop} in {selectedMarket}.
            </p>
          </div>
          <span className="text-xs text-slate-400 font-medium">
            {referenceRates.length} published record{referenceRates.length !== 1 ? 's' : ''}
          </span>
        </div>

        {referenceRates.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {referenceRates.map((r: any) => (
              <div
                key={r.rate_id}
                className="p-4 rounded-xl border border-blue-100 bg-blue-50/30 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{r.crop}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800">
                    {r.market || selectedMarket}
                  </span>
                </div>
                <div className="text-xl font-black text-slate-900">
                  ₹{Number(r.price).toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-normal text-slate-500">/{r.unit || 'quintal'}</span>
                </div>
                <div className="text-[11px] text-slate-500 flex flex-col gap-0.5 pt-1 border-t border-blue-100">
                  <span>Source: <strong className="text-slate-700">{r.source || 'Admin Department'}</strong></span>
                  <span>Published: <strong className="text-slate-700">{r.publication_date || r.updated_at}</strong></span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            No admin-managed reference rate currently published for {selectedCrop} in {selectedMarket}.
          </div>
        )}
      </div>

      {/* Matching Commercial Buyer Demands Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                Active Commercial Buyer Demands
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Direct Market Linking
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified buyers seeking procurement of {selectedCrop} in {selectedDistrict} and nearby yards.
            </p>
          </div>
          <span className="text-xs text-slate-400 font-medium">
            {buyerDemands.length} active demand offer{buyerDemands.length !== 1 ? 's' : ''}
          </span>
        </div>

        {buyerDemands.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {buyerDemands.map((d: any) => (
              <div
                key={d.listing_id}
                className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/20 space-y-2.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{d.crop} {d.variety ? `(${d.variety})` : ''}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                      {d.quality_grade || 'Standard Grade'}
                    </span>
                  </div>

                  <div className="mt-2 flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Offered Price</span>
                      <span className="text-lg font-black text-emerald-800">
                        ₹{Number(d.offered_price).toLocaleString('en-IN')}
                        <span className="text-xs font-normal text-slate-500"> /{d.price_unit || 'quintal'}</span>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Volume Needed</span>
                      <span className="text-sm font-bold text-slate-800">
                        {d.quantity} {d.quantity_unit || 'quintals'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-600 space-y-1">
                    <p className="truncate flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 inline" /><span>{d.delivery_location}</span></p>
                    {d.notes && <p className="text-slate-500 italic text-[10px]">&quot;{d.notes}&quot;</p>}
                  </div>
                </div>

                <div className="pt-2 border-t border-emerald-100/80 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Buyer: <strong className="text-slate-800">{d.buyer_name || 'Registered Buyer'}</strong></span>
                  {d.contact_phone ? (
                    <a
                      href={`tel:${d.contact_phone}`}
                      className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold text-[10px] hover:bg-emerald-700 transition"
                    >
                      Call Buyer
                    </a>
                  ) : (
                    <span className="text-slate-400 text-[10px]">Contact Protected</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            No active buyer demand listings found matching {selectedCrop}. New procurement requests appear when published by verified commercial buyers.
          </div>
        )}
      </div>

      {/* System Integrity & Data Transparency Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Data Source Integrity &amp; Advisory Policy
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Source Name</span>
            <span className="font-bold text-slate-800 mt-0.5 block">
              {marketData?.dataSource === 'DEMO_DATA' ? 'Simulated Agmarknet Demo Data' : 'Government of India (data.gov.in)'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Data Attribution</span>
            <span className="font-bold text-slate-800 mt-0.5 block">
              {marketData?.dataStatus === 'DEMO_DATA' ? 'Deterministic Demo Data' : 'Official APMC Wholesale Bulletins'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Cache Validity</span>
            <span className="font-bold text-slate-800 mt-0.5 block">10-Minute Server TTL</span>
          </div>

          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Advisory Scope</span>
            <span className="font-bold text-slate-800 mt-0.5 block">Rule-Based Decision Support</span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-700">Non-Warranty Disclaimer:</strong> FarmGen provides market trend indicators and rule-based decision support strictly as an informational aid. Market volatility, transportation logistics, produce grade/quality, and actual buyer negotiations dictate final transaction rates. FarmGen never guarantees prices or financial returns.
          </p>
        </div>
      </div>
    </div>
  );
};
