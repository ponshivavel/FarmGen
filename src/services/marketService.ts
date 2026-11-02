import { MarketOverviewData, MarketPricePoint } from '../types/farm';
import { IS_DEMO_MODE } from '../config/constants';

/**
 * FarmGen Market Service
 * Fetches Mandi / APMC agricultural prices and rule-based selling recommendations
 * from the FarmGen Python backend (/api/market/*).
 */
export async function getMarketData(
  commodity = 'Tomato',
  district = 'Karur',
  state = 'Tamil Nadu',
  market?: string,
  options?: { demo?: boolean; forceRefresh?: boolean }
): Promise<MarketOverviewData> {
  const cropTrimmed = commodity?.trim() || '';

  if (!cropTrimmed) {
    return {
      commodity: 'Not Specified',
      market: market || district || 'Local Mandi',
      currentPrice: 0,
      unit: '₹ / quintal',
      priceTrend: [],
      statusLabel: 'Crop Required',
      updatedDate: 'N/A',
      recommendationBadge: 'INSUFFICIENT_DATA',
      decision: 'INSUFFICIENT_DATA',
      confidence: 'LOW',
      decisionReason: 'No crop specified in farm profile.',
      decisionExplanation: 'Please select an active crop in your farm profile to view relevant Mandi rates and selling analysis.',
      disclaimer: 'Market rates require a specified commodity.',
      apiStatus: 'CROP_REQUIRED',
      dataStatus: 'NO_DATA',
      dataSource: 'UNAVAILABLE',
      dataSourceStatus: 'NO_DATA',
      dataSourceLabel: 'No crop profile',
      isDemo: false,
    };
  }

  const queryParams = new URLSearchParams({
    crop: cropTrimmed,
    state: state || 'Tamil Nadu',
    days: '7',
    limit: '50',
  });

  if (district) {
    queryParams.set('district', district);
  }
  if (market) {
    queryParams.set('market', market);
  }
  if (options?.demo !== undefined) {
    queryParams.set('demo', String(options.demo));
  }
  if (options?.forceRefresh) {
    queryParams.set('forceRefresh', 'true');
  }

  try {
    const response = await fetch(`/api/market/prices?${queryParams.toString()}`);
    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}: ${response.statusText}`);
    }

    const json = await response.json();

    // Map price records to chart points
    const pricePoints: MarketPricePoint[] = (json.prices || []).map((p: any, idx: number) => {
      let formattedDate = p.date || '';
      try {
        const parts = p.date.split('-');
        if (parts.length === 3) {
          const dt = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
          formattedDate = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        }
      } catch {
        formattedDate = p.date;
      }
      return {
        day: `Day ${idx + 1}`,
        date: formattedDate,
        price: p.modalPrice,
        formattedPrice: `₹${Math.round(p.modalPrice).toLocaleString('en-IN')}`,
      };
    });

    const currentPrice = json.trend?.currentModalPrice || (pricePoints.length > 0 ? pricePoints[pricePoints.length - 1].price : 0);

    let dataSourceLabel = 'Government Mandi Data (data.gov.in)';
    if (json.isDemo || json.dataSource === 'DEMO_DATA') {
      dataSourceLabel = 'Simulated Mandi Demo Data';
    } else if (json.dataStatus === 'NO_DATA' || json.status === 'MARKET_API_KEY_MISSING' || json.status === 'error') {
      dataSourceLabel = json.status === 'MARKET_API_KEY_MISSING' ? 'Server API Key Not Configured' : 'Live Data Unavailable';
    }

    const isNoData = json.dataStatus === 'NO_DATA' || json.status === 'error';
    const recBadge = json.recommendation?.decision || (isNoData ? 'INSUFFICIENT_DATA' : 'MONITOR');

    return {
      commodity: json.commodity || cropTrimmed,
      market: json.market || market || district || 'Local Mandi',
      currentPrice: currentPrice,
      unit: '₹ / quintal',
      priceTrend: pricePoints,
      statusLabel: json.dataStatus === 'DEMO_DATA' ? 'Demo Mandi Data' : json.dataStatus === 'REAL_DATA' ? 'Official Mandi Data' : 'No Data Available',
      updatedDate: json.lastUpdated ? new Date(json.lastUpdated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent',
      recommendationBadge: recBadge,
      decision: json.recommendation?.decision || (isNoData ? 'INSUFFICIENT_DATA' : 'MONITOR'),
      confidence: json.recommendation?.confidence || (isNoData ? 'LOW' : 'MEDIUM'),
      decisionReason: json.recommendation?.reason || (json.disclaimer || ''),
      decisionExplanation: json.recommendation?.explanation || (json.disclaimer || 'Mandi intelligence is currently unavailable for this crop and location.'),
      sevenDayChange: json.trend ? {
        absolute: json.trend.absoluteChange,
        percentage: json.trend.percentageChange,
        formatted: `${json.trend.percentageChange >= 0 ? '+' : ''}${json.trend.percentageChange}%`,
        direction: json.trend.trendDirection || 'neutral',
      } : undefined,
      trendStatus: json.trend?.trendStatus || 'INSUFFICIENT_DATA',
      dataSource: json.dataSource,
      dataSourceStatus: json.dataStatus,
      dataSourceLabel,
      sourceStatus: json.sourceStatus || (json.isDemo ? 'DEMO_DATA' : json.dataStatus === 'REAL_DATA' ? 'REAL_DATA' : 'UNAVAILABLE'),
      sourceLabel: json.sourceLabel || (json.isDemo ? 'Demo Mandi Data' : json.dataStatus === 'REAL_DATA' ? 'Live APMC Mandi Data' : 'Market data unavailable'),
      isDemo: Boolean(json.isDemo),
      comparison: json.comparison,
      disclaimer: json.recommendation?.disclaimer ||
        'Mandi prices and recommendations are purely advisory for decision-support and do not guarantee future prices or profits.',
      apiStatus: json.status,
      dataStatus: json.dataStatus,
    };
  } catch (err: any) {
    console.warn('[MarketService] Failed to load market data:', err);
    return {
      commodity: cropTrimmed,
      market: market || district || 'Local Mandi',
      currentPrice: 0,
      unit: '₹ / quintal',
      priceTrend: [],
      statusLabel: 'Connection Issue',
      updatedDate: 'N/A',
      recommendationBadge: 'INSUFFICIENT_DATA',
      decision: 'INSUFFICIENT_DATA',
      confidence: 'LOW',
      decisionReason: 'Failed to connect to market service.',
      decisionExplanation: 'The backend market service was unreachable. Check network or server status.',
      disclaimer: 'Advisory market intelligence unavailable.',
      apiStatus: 'error',
      dataStatus: 'NO_DATA',
      dataSource: 'UNAVAILABLE',
      dataSourceStatus: 'UNAVAILABLE',
      dataSourceLabel: 'Service Unreachable',
      isDemo: false,
    };
  }
}

export interface BuyerDemandItem {
  listing_id: string;
  buyer_id: string;
  buyer_name: string;
  crop: string;
  variety?: string;
  quantity: number;
  quantity_unit: string;
  offered_price: number;
  price_unit: string;
  quality_grade?: string;
  delivery_location: string;
  district?: string;
  contact_method: string;
  contact_phone?: string;
  contact_email?: string;
  status: string;
  notes?: string;
  expiry_date?: string;
  contact_masked?: boolean;
}

export async function fetchMatchingBuyerDemands(crop: string, district?: string): Promise<{
  demands: BuyerDemandItem[];
  totalDemands: number;
  authenticatedViewer: boolean;
}> {
  try {
    const params = new URLSearchParams({ crop });
    if (district) params.set('district', district);
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('farmgen_auth_token') : null;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/market/buyer-demands?${params.toString()}`, { headers });
    if (!res.ok) return { demands: [], totalDemands: 0, authenticatedViewer: false };
    const data = await res.json();
    return {
      demands: data.demands || [],
      totalDemands: data.totalDemands || 0,
      authenticatedViewer: Boolean(data.authenticatedViewer),
    };
  } catch (err) {
    console.warn('[MarketService] Failed to fetch buyer demands:', err);
    return { demands: [], totalDemands: 0, authenticatedViewer: false };
  }
}

export async function fetchReferenceRates(crop: string, market?: string): Promise<any[]> {
  try {
    const params = new URLSearchParams({ crop });
    if (market) params.set('market', market);
    const res = await fetch(`/api/market/reference-rates?${params.toString()}`);
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.warn('[MarketService] Failed to fetch reference rates:', err);
    return [];
  }
}
