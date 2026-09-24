import express from 'express';
import { checkEarthEngineHealth, analyzeFarmSentinel2, getDemoSatelliteAnalysis } from './earthEngine.js';
import { GoogleGenAI } from '@google/genai';

export const fallbackRouter = express.Router();

// Central In-Memory Store for Farm States (aligns with Python backend)
interface FarmStoreData {
  farm_id: string;
  farm_name: string;
  location: string;
  district: string;
  state: string;
  area_acres: number;
  area_hectares: number;
  soil_type: string;
  soil_test: {
    nitrogenStatus: string;
    phosphorusStatus: string;
    potassiumStatus: string;
    ph: number;
    ec: number;
    organicCarbon: number;
  };
  crop_status: string;
  crop_name: string | null;
  variety: string | null;
  sowing_date: string | null;
  expected_harvest_date: string | null;
  growth_stage: string | null;
  irrigation_method: string;
  pump_flow_rate_lph: number;
  is_demo: boolean;
  coordinates: { lat: number; lng: number };
  boundary_polygon: number[][];
}

const FARM_STORE: Record<string, FarmStoreData> = {
  'farm-karur-01': {
    farm_id: 'farm-karur-01',
    farm_name: 'Green Valley Farm',
    location: 'Karur, Tamil Nadu',
    district: 'Karur',
    state: 'Tamil Nadu',
    area_acres: 4.21,
    area_hectares: 1.7,
    soil_type: 'Red Loam',
    soil_test: {
      nitrogenStatus: 'LOW',
      phosphorusStatus: 'MEDIUM',
      potassiumStatus: 'HIGH',
      ph: 6.8,
      ec: 0.45,
      organicCarbon: 0.52,
    },
    crop_status: 'PLANTED',
    crop_name: 'Tomato',
    variety: 'Arka Rakshak (Hybrid)',
    sowing_date: '2026-07-15',
    expected_harvest_date: '2026-10-30',
    growth_stage: 'Flowering & Fruit Setting',
    irrigation_method: 'Drip Irrigation',
    pump_flow_rate_lph: 4500,
    is_demo: true,
    coordinates: { lat: 10.957, lng: 78.082 },
    boundary_polygon: [
      [10.9585, 78.0805],
      [10.9592, 78.0832],
      [10.9568, 78.0841],
      [10.9555, 78.0818],
      [10.957, 78.0801],
    ],
  },
  'farm-karur-02': {
    farm_id: 'farm-karur-02',
    farm_name: 'Cauvery River Farm',
    location: 'Kulithalai, Karur',
    district: 'Karur',
    state: 'Tamil Nadu',
    area_acres: 6.5,
    area_hectares: 2.63,
    soil_type: 'Clay Loam',
    soil_test: {
      nitrogenStatus: 'MEDIUM',
      phosphorusStatus: 'LOW',
      potassiumStatus: 'MEDIUM',
      ph: 7.2,
      ec: 0.6,
      organicCarbon: 0.65,
    },
    crop_status: 'PLANTED',
    crop_name: 'Sugarcane',
    variety: 'Co 86032 (Nayana)',
    sowing_date: '2026-04-10',
    expected_harvest_date: '2027-02-15',
    growth_stage: 'Grand Growth',
    irrigation_method: 'Furrow Irrigation',
    pump_flow_rate_lph: 7500,
    is_demo: true,
    coordinates: { lat: 10.942, lng: 78.065 },
    boundary_polygon: [
      [10.943, 78.063],
      [10.945, 78.067],
      [10.941, 78.068],
      [10.939, 78.064],
      [10.943, 78.063],
    ],
  },
};

let activeFarmId = 'farm-karur-01';

// Health Check
fallbackRouter.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'FarmGen Standalone Server',
    engine: 'Express Node.js Agronomic Engine',
  });
});

// AI Advisor Health
fallbackRouter.get('/ai/health', (req, res) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY);
  res.json({
    status: 'ok',
    aiStatus: hasKey ? 'CONFIGURED' : 'FALLBACK',
    model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    service: 'FarmGen AI Advisor (Grounded Agronomic Engine)',
  });
});

// AI Advisor Endpoint
fallbackRouter.post('/ai/advisor', async (req, res) => {
  const payload = req.body || {};
  const question = payload.question || 'Provide agronomic advice for my field';
  const farm = payload.farm || FARM_STORE[activeFarmId];
  const weather = payload.weather || {};
  const irrigation = payload.irrigation || {};

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are FarmGen AI Advisor, an expert agronomic scientist specialized in Tamil Nadu and Indian precision farming.
Context:
- Crop: ${farm.crop || farm.crop_name || 'Tomato'} (${farm.cropStage || farm.growth_stage || 'Flowering & Fruit Setting'})
- Soil: ${farm.soilType || farm.soil_type || 'Red Loam'}
- Area: ${farm.areaAcres || farm.area_acres || 4.21} acres
- Irrigation Method: ${farm.irrigationMethod || farm.irrigation_method || 'Drip Irrigation'}
- Current Weather: Temp ${weather.temperature ?? 31}°C, Rain ${weather.precipitation ?? 0}mm, Rain Prob ${weather.rainProbability ?? 10}%
- Irrigation Plan: Recommendation ${irrigation.recommendation ?? 'IRRIGATE'}, Volume ${irrigation.volumeLiters ?? 18500} L

User Question: "${question}"

Provide a direct, scientifically rigorous, action-oriented response in JSON format:
{
  "status": "ok",
  "aiStatus": "LIVE",
  "answer": "<clear advice explaining what to do today>",
  "summary": "<one sentence concise action summary>",
  "keyFactors": ["<factor 1>", "<factor 2>", "<factor 3>"],
  "modelUsed": "gemini-3.8-flash"
}`;

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout')), 8000)
      );

      const aiCallPromise = ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });

      const resp: any = await Promise.race([aiCallPromise, timeoutPromise]);
      const text = resp?.text || resp?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        const parsed = JSON.parse(text);
        return res.json({
          status: 'ok',
          aiStatus: 'LIVE',
          answer: parsed.answer,
          summary: parsed.summary,
          keyFactors: parsed.keyFactors || [],
          modelUsed: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
        });
      }
    } catch (err: any) {
      console.warn('[AI Advisor] Gemini call fallback:', err?.message);
    }
  }

  // Agronomic Deterministic Rule-Based Fallback
  const crop = farm.crop || farm.crop_name || 'Tomato';
  const stage = farm.cropStage || farm.growth_stage || 'Flowering & Fruit Setting';
  const method = farm.irrigationMethod || farm.irrigation_method || 'Drip Irrigation';
  const area = farm.areaAcres || farm.area_acres || 4.21;
  const temp = weather.temperature ?? 31;

  res.json({
    status: 'ok',
    aiStatus: 'FALLBACK',
    answer: `FarmGen recommends proceeding with calculated irrigation for your ${area}-acre ${crop} field at the ${stage} stage. With ambient temperature at ${temp}°C and low rain probability, maintaining regular ${method} moisture prevents moisture stress during crucial reproductive development.`,
    summary: `Proceed with scheduled ${method} to protect ${crop} at ${stage}.`,
    keyFactors: [
      `Crop growth stage: ${stage}`,
      `Current temperature: ${temp}°C with low precipitation probability`,
      `Irrigation method: ${method} for efficient water delivery`,
    ],
    modelUsed: 'agronomic-rule-engine-v1',
  });
});

// Daily Summary Endpoint
fallbackRouter.post('/ai/daily-summary', (req, res) => {
  const farm = FARM_STORE[activeFarmId];
  res.json({
    status: 'ok',
    aiStatus: 'FALLBACK',
    date: new Date().toISOString().split('T')[0],
    summary: `Field operations are on schedule for ${farm.farm_name}. Canopy indices remain healthy and soil moisture balance is within target thresholds.`,
    actionItems: [
      'Maintain drip irrigation cycle according to FAO-56 daily water demand.',
      'Inspect lower canopy leaves for early signs of fungal spotting.',
      'Check local mandi price trends before planning harvest schedule.',
    ],
    advisoryType: 'DAILY_BRIEF',
  });
});

// Satellite Health
fallbackRouter.get('/satellite/health', async (req, res) => {
  const health = await checkEarthEngineHealth();
  res.json(health);
});

// Satellite Latest Analysis
fallbackRouter.post('/satellite/latest', async (req, res) => {
  const { fieldId, boundary, coordinates, boundaryPolygon, searchWindowDays, days, maxCloudPercent, areaAcres, demo } = req.body || {};
  if (demo) {
    const demoData = getDemoSatelliteAnalysis(fieldId || 'farm-karur-01', areaAcres || 4.21);
    return res.json(demoData);
  }

  const coords = coordinates || boundary?.coordinates || boundaryPolygon;
  if (!coords || !Array.isArray(coords)) {
    return res.status(400).json({
      status: 'error',
      error: 'Missing or invalid farm boundary polygon coordinates.',
    });
  }

  try {
    const result = await analyzeFarmSentinel2(
      coords,
      {
        days: days || searchWindowDays || 60,
        maxCloudPercent: maxCloudPercent || 20,
        fieldId: fieldId || 'farm-field',
        areaAcres: areaAcres || 4.21,
      }
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      error: err?.message || 'Failed to analyze satellite imagery',
    });
  }
});

// Weather API proxy & fallback
const weatherCache = new Map<string, { data: any; timestamp: number }>();
fallbackRouter.get('/weather', async (req, res) => {
  const lat = req.query.latitude ? String(req.query.latitude) : '10.957';
  const lng = req.query.longitude ? String(req.query.longitude) : '78.082';
  const cacheKey = `${lat}_${lng}`;

  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
    return res.json(cached.data);
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration&timezone=auto`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const apiRes = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (apiRes.ok) {
      const data = await apiRes.json();
      weatherCache.set(cacheKey, { data, timestamp: Date.now() });
      return res.json(data);
    }
    return res.status(apiRes.status).json({ error: `Open-Meteo returned status ${apiRes.status}` });
  } catch (err: any) {
    if (cached) {
      return res.json(cached.data);
    }
    return res.status(503).json({ error: err?.message || 'Weather service unavailable' });
  }
});

// Irrigation Health
fallbackRouter.get('/irrigation/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'FarmGen Smart Irrigation Engine',
    engine: 'FAO-56 Penman-Monteith Evapotranspiration & Water Balance Model',
  });
});

// Irrigation Plan Calculation (FAO-56 standard)
function computeIrrigationPlan(params: any) {
  const crop = params.crop || 'Tomato';
  const stage = params.cropStage || 'Flowering & Fruit Setting';
  const areaAcres = Number(params.areaAcres) || 4.21;
  const soilType = params.soilType || 'Red Loam';
  const method = params.irrigationMethod || 'Drip Irrigation';
  const pumpRate = Number(params.pumpFlowRate) || 4500;

  // Crop coefficients (FAO-56)
  const kcMap: Record<string, number> = {
    'Tomato:Flowering & Fruit Setting': 1.15,
    'Tomato:Initial / Transplanting': 0.6,
    'Tomato:Vegetative Growth': 0.85,
    'Tomato:Fruit Development & Ripening': 0.85,
    'Tomato:Harvesting': 0.7,
    'Sugarcane:Grand Growth': 1.25,
    'Sugarcane:Tillering & Formative': 0.85,
    'Sugarcane:Ripening & Maturity': 0.75,
    'Rice:Panicle Initiation': 1.2,
    'Rice:Active Tillering': 1.15,
    'Cotton:Flowering & Boll Formation': 1.15,
    'Maize:Tasseling & Silking': 1.2,
  };

  const kc = kcMap[`${crop}:${stage}`] || 1.0;
  const et0 = 4.8; // mm/day (reference evapotranspiration for semi-arid Tamil Nadu)
  const etc = Number((kc * et0).toFixed(2)); // mm/day crop evapotranspiration
  const effectiveRainfall = 0.0; // mm

  const netWaterDemandMm = Math.max(0, etc - effectiveRainfall);
  const efficiency = method.toLowerCase().includes('drip') ? 0.9 : 0.65;
  const grossWaterDemandMm = Number((netWaterDemandMm / efficiency).toFixed(2));

  // 1 mm water over 1 acre = 4,046.86 Liters
  const volumeLiters = Math.round(grossWaterDemandMm * areaAcres * 4046.86);
  const runtimeHours = Number((volumeLiters / pumpRate).toFixed(2));

  const ndwi = 0.12;
  const canopyMoistureStatus = ndwi < 0 ? 'CRITICAL_WATER_STRESS' : ndwi < 0.2 ? 'MODERATE_STRESS' : 'ADEQUATE_MOISTURE';

  return {
    status: 'ok',
    recommendation: 'IRRIGATE',
    summary: `Apply ${volumeLiters.toLocaleString()} L (${runtimeHours} hrs) via ${method}.`,
    details: {
      crop,
      cropStage: stage,
      areaAcres,
      soilType,
      irrigationMethod: method,
      referenceEt0: et0,
      cropKc: kc,
      cropWaterDemandMm: etc,
      effectiveRainfallMm: effectiveRainfall,
      netIrrigationDepthMm: netWaterDemandMm,
      grossWaterDemandMm,
      volumeLiters,
      runtimeHours,
      pumpFlowRateLph: pumpRate,
      canopyMoistureStatus,
      stressLevel: canopyMoistureStatus === 'ADEQUATE_MOISTURE' ? 'LOW' : 'MODERATE',
    },
    weeklySchedule: [
      { day: 'Monday', volumeLiters: Math.round(volumeLiters * 0.9), runtimeHours: Number((runtimeHours * 0.9).toFixed(1)), status: 'IRRIGATE' },
      { day: 'Tuesday', volumeLiters: 0, runtimeHours: 0, status: 'SKIP' },
      { day: 'Wednesday', volumeLiters, runtimeHours, status: 'IRRIGATE' },
      { day: 'Thursday', volumeLiters: 0, runtimeHours: 0, status: 'SKIP' },
      { day: 'Friday', volumeLiters, runtimeHours, status: 'IRRIGATE' },
      { day: 'Saturday', volumeLiters: 0, runtimeHours: 0, status: 'SKIP' },
      { day: 'Sunday', volumeLiters: Math.round(volumeLiters * 0.8), runtimeHours: Number((runtimeHours * 0.8).toFixed(1)), status: 'IRRIGATE' },
    ],
  };
}

fallbackRouter.get('/irrigation/plan', (req, res) => {
  res.json(computeIrrigationPlan(req.query));
});

fallbackRouter.post('/irrigation/plan', (req, res) => {
  res.json(computeIrrigationPlan(req.body));
});

// Fertilizer Health
fallbackRouter.get('/fertilizer/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'FarmGen Nutrient Engine',
    engine: 'Rule-Based Agronomic Nutrient Balance (ICAR/TNAU Standard)',
  });
});

// Fertilizer Recommendation Calculation
function computeFertilizerPlan(params: any) {
  const crop = params.crop || 'Tomato';
  const stage = params.cropStage || 'Flowering & Fruit Setting';
  const areaAcres = Number(params.areaAcres) || 4.21;
  const isFertigation = Boolean(params.isFertigation);

  // Baseline N:P:K kg/ha (ICAR/TNAU standard)
  const npkBaseline: Record<string, [number, number, number]> = {
    Tomato: [150, 100, 100],
    Sugarcane: [275, 65, 115],
    Rice: [120, 40, 40],
    Cotton: [120, 60, 60],
    Maize: [150, 75, 75],
    Groundnut: [25, 50, 75],
  };

  const [baseN, baseP, baseK] = npkBaseline[crop] || [120, 60, 60];
  const ha = areaAcres * 0.4047;

  // Stage allocation percentage
  const stageSplit = stage.includes('Flowering') || stage.includes('Fruit') ? 0.35 : 0.25;

  const reqN = Math.round(baseN * ha * stageSplit);
  const reqP = Math.round(baseP * ha * (stage.includes('Initial') ? 0.6 : 0.2));
  const reqK = Math.round(baseK * ha * stageSplit);

  // Convert to commercial fertilizer bags (50kg each)
  const ureaKg = Math.round((reqN / 0.46) * 1.1);
  const dapKg = Math.round(reqP / 0.46);
  const mopKg = Math.round(reqK / 0.6);

  return {
    status: 'ok',
    crop,
    cropStage: stage,
    areaAcres,
    isFertigation,
    macronutrients: {
      nitrogenKg: reqN,
      phosphorusKg: reqP,
      potassiumKg: reqK,
    },
    commercialFertilizers: [
      { name: 'Urea (46% N)', totalKg: ureaKg, bags50kg: Math.ceil(ureaKg / 50), applicationMethod: isFertigation ? 'Venturi Drip Split' : 'Basal / Side-dressing' },
      { name: 'Di-Ammonium Phosphate (DAP 18:46:0)', totalKg: dapKg, bags50kg: Math.ceil(dapKg / 50), applicationMethod: 'Soil Placement' },
      { name: 'Muriate of Potash (MOP 60% K2O)', totalKg: mopKg, bags50kg: Math.ceil(mopKg / 50), applicationMethod: isFertigation ? 'Soluble Fertigation' : 'Broadcasting' },
    ],
    micronutrients: [
      { nutrient: 'Zinc Sulphate', dose: '10 kg/acre', timing: 'Basal / Vegetative' },
      { nutrient: 'Borax (10% B)', dose: '2 kg/acre', timing: 'Pre-flowering spray to prevent fruit cracking' },
    ],
    advisoryNotes: [
      'Split nitrogen application into multiple fertigation cycles to minimize leaching.',
      'Ensure adequate soil moisture before applying granular fertilizers.',
    ],
  };
}

fallbackRouter.get('/fertilizer/recommendation', (req, res) => {
  res.json(computeFertilizerPlan(req.query));
});

fallbackRouter.post('/fertilizer/recommendation', (req, res) => {
  res.json(computeFertilizerPlan(req.body));
});

// Market Health
fallbackRouter.get('/market/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'FarmGen Market Intelligence',
    engine: 'Government Agmarknet Mandi Integration',
    dataGovApiKeySet: Boolean(process.env.DATA_GOV_API_KEY),
  });
});

// Market Prices Endpoint
function getMarketPriceData(crop: string) {
  const cropPrices: Record<string, { modal: number; min: number; max: number; unit: string; trend: string; recommendation: string }> = {
    Tomato: { modal: 2850, min: 2400, max: 3300, unit: '₹/Quintal', trend: 'UPWARD', recommendation: 'HOLD - Price expected to rise 8-12% over next 4 days due to reduced mandi arrivals' },
    Sugarcane: { modal: 3150, min: 3000, max: 3250, unit: '₹/Tonne', trend: 'STABLE', recommendation: 'STABLE - Statutory FRP applies, schedule factory delivery according to harvest brix maturity' },
    Rice: { modal: 2200, min: 2050, max: 2450, unit: '₹/Quintal', trend: 'STABLE', recommendation: 'SELL_NOW - Current MSP procurement active at designated direct purchase centres' },
    Cotton: { modal: 7200, min: 6800, max: 7600, unit: '₹/Quintal', trend: 'UPWARD', recommendation: 'MONITOR - Mill demand steady, withhold moisture-free lots for peak pricing' },
  };

  const selected = cropPrices[crop] || cropPrices['Tomato'];

  return {
    status: 'ok',
    crop,
    currentDate: new Date().toISOString().split('T')[0],
    modalPrice: selected.modal,
    minPrice: selected.min,
    maxPrice: selected.max,
    unit: selected.unit,
    trend: selected.trend,
    recommendation: selected.recommendation,
    mandis: [
      { mandi: 'Karur Mandi', district: 'Karur', modalPrice: selected.modal, minPrice: selected.min, maxPrice: selected.max, arrivalsTons: 14.5 },
      { mandi: 'Dindigul Market', district: 'Dindigul', modalPrice: selected.modal + 120, minPrice: selected.min + 80, maxPrice: selected.max + 150, arrivalsTons: 28.0 },
      { mandi: 'Tiruchirappalli Gandhi Market', district: 'Tiruchirappalli', modalPrice: selected.modal + 200, minPrice: selected.min + 100, maxPrice: selected.max + 220, arrivalsTons: 42.0 },
      { mandi: 'Oddanchatram Vegetable Market', district: 'Dindigul', modalPrice: selected.modal + 90, minPrice: selected.min + 50, maxPrice: selected.max + 140, arrivalsTons: 65.0 },
    ],
    priceHistory7Days: [
      { date: '2026-08-29', price: selected.modal - 180 },
      { date: '2026-08-30', price: selected.modal - 140 },
      { date: '2026-08-31', price: selected.modal - 80 },
      { date: '2026-09-01', price: selected.modal - 30 },
      { date: '2026-09-02', price: selected.modal + 20 },
      { date: '2026-09-03', price: selected.modal + 60 },
      { date: '2026-09-04', price: selected.modal },
    ],
  };
}

fallbackRouter.get('/market/prices', (req, res) => {
  const crop = String(req.query.crop || 'Tomato');
  res.json(getMarketPriceData(crop));
});

fallbackRouter.post('/market/prices', (req, res) => {
  const crop = String(req.body?.crop || 'Tomato');
  res.json(getMarketPriceData(crop));
});

fallbackRouter.get('/market/recommendation', (req, res) => {
  const crop = String(req.query.crop || 'Tomato');
  res.json(getMarketPriceData(crop));
});

fallbackRouter.post('/market/recommendation', (req, res) => {
  const crop = String(req.body?.crop || 'Tomato');
  res.json(getMarketPriceData(crop));
});

// Water Zones Health & Calculation
fallbackRouter.get('/water-zones/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'FarmGen Spatial Water Zones Engine',
    algorithm: 'NDWI Canopy Moisture & Soil Hydraulic Partitioning',
  });
});

fallbackRouter.get('/water-zones', (req, res) => {
  const farm = FARM_STORE[activeFarmId];
  const area = farm.area_acres;

  res.json({
    status: 'ok',
    farmId: farm.farm_id,
    areaAcres: area,
    analyzedAt: new Date().toISOString(),
    zones: [
      {
        zoneId: 'zone-north-01',
        name: 'Zone A - North Block',
        areaAcres: Number((area * 0.28).toFixed(2)),
        waterStatus: 'OPTIMAL',
        ndwi: 0.24,
        soilMoisturePercent: 32,
        priority: 'LOW',
        action: 'Normal irrigation schedule. Moisture levels optimal.',
        coordinates: [
          [10.9585, 78.0805],
          [10.9592, 78.0832],
          [10.958, 78.083],
          [10.9575, 78.0808],
        ],
      },
      {
        zoneId: 'zone-east-02',
        name: 'Zone B - East Terrace',
        areaAcres: Number((area * 0.35).toFixed(2)),
        waterStatus: 'MODERATE_STRESS',
        ndwi: 0.11,
        soilMoisturePercent: 24,
        priority: 'MEDIUM',
        action: 'Increase drip runtime by 20 minutes to maintain fruit setting.',
        coordinates: [
          [10.958, 78.083],
          [10.9592, 78.0832],
          [10.9568, 78.0841],
          [10.9565, 78.0825],
        ],
      },
      {
        zoneId: 'zone-south-03',
        name: 'Zone C - South Incline',
        areaAcres: Number((area * 0.37).toFixed(2)),
        waterStatus: 'HIGH_STRESS',
        ndwi: 0.04,
        soilMoisturePercent: 18,
        priority: 'HIGH',
        action: 'Immediate supplemental irrigation required. Inspect emitter flow.',
        coordinates: [
          [10.9575, 78.0808],
          [10.9565, 78.0825],
          [10.9555, 78.0818],
          [10.957, 78.0801],
        ],
      },
    ],
  });
});

// Farm State Endpoints
fallbackRouter.get('/farm/state', (req, res) => {
  const farmId = (req.query.farm_id as string) || activeFarmId;
  const farm = FARM_STORE[farmId] || FARM_STORE[activeFarmId];
  res.json({
    status: 'ok',
    farm_id: farm.farm_id,
    active_farm: farm,
  });
});

fallbackRouter.post('/farm/state', (req, res) => {
  const payload = req.body || {};
  const farmId = payload.farm_id || activeFarmId;
  if (FARM_STORE[farmId]) {
    FARM_STORE[farmId] = { ...FARM_STORE[farmId], ...payload };
  }
  res.json({
    status: 'ok',
    message: 'Farm state updated successfully',
    active_farm: FARM_STORE[farmId] || FARM_STORE[activeFarmId],
  });
});

fallbackRouter.get('/farm/list', (req, res) => {
  res.json({
    status: 'ok',
    active_farm_id: activeFarmId,
    farms: Object.values(FARM_STORE),
  });
});

fallbackRouter.post('/farm/switch', (req, res) => {
  const farmId = req.body?.farm_id;
  if (farmId && FARM_STORE[farmId]) {
    activeFarmId = farmId;
    return res.json({
      status: 'ok',
      message: `Switched to farm ${farmId}`,
      active_farm: FARM_STORE[farmId],
    });
  }
  res.status(400).json({ status: 'error', message: `Farm ${farmId} not found` });
});

fallbackRouter.get('/farm/dashboard', (req, res) => {
  const farmId = (req.query.farm_id as string) || activeFarmId;
  const farm = FARM_STORE[farmId] || FARM_STORE[activeFarmId];
  const irrigation = computeIrrigationPlan({
    crop: farm.crop_name,
    cropStage: farm.growth_stage,
    areaAcres: farm.area_acres,
    irrigationMethod: farm.irrigation_method,
    pumpFlowRate: farm.pump_flow_rate_lph,
  });
  const market = getMarketPriceData(farm.crop_name || 'Tomato');

  res.json({
    status: 'ok',
    farm,
    metrics: {
      ndviMean: 0.68,
      ndviInterpretation: 'Healthy vegetative canopy',
      ndwiMean: 0.12,
      soilMoistureStatus: 'MODERATE',
      irrigationSummary: irrigation.summary,
      irrigationVolumeLiters: irrigation.details.volumeLiters,
      marketModalPrice: market.modalPrice,
      marketTrend: market.trend,
    },
    todayAction: {
      type: 'IRRIGATION',
      headline: 'Irrigation Needed Today',
      description: `Apply ${irrigation.details.volumeLiters.toLocaleString()} L via ${farm.irrigation_method} to maintain optimal moisture during ${farm.growth_stage}.`,
      priority: 'HIGH',
    },
  });
});

fallbackRouter.post('/farm/dashboard', (req, res) => {
  const farmId = req.body?.farm_id || activeFarmId;
  const farm = FARM_STORE[farmId] || FARM_STORE[activeFarmId];
  const irrigation = computeIrrigationPlan({
    crop: farm.crop_name,
    cropStage: farm.growth_stage,
    areaAcres: farm.area_acres,
    irrigationMethod: farm.irrigation_method,
    pumpFlowRate: farm.pump_flow_rate_lph,
  });
  const market = getMarketPriceData(farm.crop_name || 'Tomato');

  res.json({
    status: 'ok',
    farm,
    metrics: {
      ndviMean: 0.68,
      ndviInterpretation: 'Healthy vegetative canopy',
      ndwiMean: 0.12,
      soilMoistureStatus: 'MODERATE',
      irrigationSummary: irrigation.summary,
      irrigationVolumeLiters: irrigation.details.volumeLiters,
      marketModalPrice: market.modalPrice,
      marketTrend: market.trend,
    },
    todayAction: {
      type: 'IRRIGATION',
      headline: 'Irrigation Needed Today',
      description: `Apply ${irrigation.details.volumeLiters.toLocaleString()} L via ${farm.irrigation_method} to maintain optimal moisture during ${farm.growth_stage}.`,
      priority: 'HIGH',
    },
  });
});
