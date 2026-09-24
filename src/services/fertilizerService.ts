import {
  FertilizerRecommendationRequest,
  FertilizerRecommendationResponse,
} from '../types/fertilizer';

export async function fetchFertilizerRecommendation(
  request: FertilizerRecommendationRequest
): Promise<FertilizerRecommendationResponse> {
  try {
    const response = await fetch('/api/fertilizer/recommendation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Fertilizer API failed with HTTP ${response.status}`);
    }

    const data: FertilizerRecommendationResponse = await response.json();
    return data;
  } catch (error) {
    console.warn('[FertilizerService] Fetch error, falling back to local computation:', error);
    return getFallbackFertilizerRecommendation(request);
  }
}

export function getFallbackFertilizerRecommendation(
  request: FertilizerRecommendationRequest
): FertilizerRecommendationResponse {
  const crop = request.crop || 'Tomato';
  const cropStatus = request.cropStatus || 'PLANTED';
  const areaAcres = request.areaAcres || 4.2;
  const isFertigation = Boolean(request.isFertigation);
  const stage = request.cropStage || 'Flowering & Fruit Setting';

  if (cropStatus === 'NOT_PLANTED') {
    return {
      status: 'NOT_PLANTED',
      calculatedAt: new Date().toISOString(),
      crop: undefined,
      variety: undefined,
      cropStatus: 'NOT_PLANTED',
      cropStage: undefined,
      cropAgeDays: null,
      areaAcres,
      soilType: request.soilType || 'Red Loam',
      irrigationMethod: request.irrigationMethod || 'Drip Irrigation',
      isFertigation: false,
      isSoilTestAdjusted: false,
      soilTestSummary: null,
      headline: 'No Active Crop',
      actionBadge: 'Add Crop Details',
      recommendationSummary: 'No active crop. Add crop details before fertilizer planning.',
      currentStageRecommendation: null,
      fullCropSchedule: [],
      totalSeasonNutrientsKgAcre: {},
      totalSeasonFertilizersTotalKg: {},
      applicationMethod: 'N/A',
      applicationTiming: 'N/A',
      applicationTips: ['Plant crop or update farm profile to generate customized fertilizer recommendation.'],
      warnings: ['Crop status is set to NOT_PLANTED. Fertilizer planning paused.'],
      reasons: ['No active crop in the field.'],
      dataSources: { fallback: 'Local Rule-Based Fallback' },
      confidence: 'LOW',
      defaultsUsed: ['Client-side fallback used due to network offline'],
      isDemo: true,
      disclaimer: 'FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.',
    };
  }

  if (cropStatus === 'HARVESTED') {
    return {
      status: 'HARVESTED',
      calculatedAt: new Date().toISOString(),
      crop,
      variety: request.variety,
      cropStatus: 'HARVESTED',
      cropStage: 'Harvest Completed',
      cropAgeDays: null,
      areaAcres,
      soilType: request.soilType || 'Red Loam',
      irrigationMethod: request.irrigationMethod || 'Drip Irrigation',
      isFertigation: false,
      isSoilTestAdjusted: false,
      soilTestSummary: null,
      headline: 'Crop Harvested',
      actionBadge: 'Harvest Completed',
      recommendationSummary: 'Crop harvested. Fertilizer planning paused.',
      currentStageRecommendation: null,
      fullCropSchedule: [],
      totalSeasonNutrientsKgAcre: {},
      totalSeasonFertilizersTotalKg: {},
      applicationMethod: 'N/A',
      applicationTiming: 'N/A',
      applicationTips: ['Incorporate organic manure / green manure before next planting cycle.'],
      warnings: ['Crop cycle ended. Fertilizer planning paused until next sowing.'],
      reasons: ['Crop harvested.'],
      dataSources: { fallback: 'Local Rule-Based Fallback' },
      confidence: 'HIGH',
      defaultsUsed: ['Client-side fallback used due to network offline'],
      isDemo: true,
      disclaimer: 'FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.',
    };
  }

  // Baseline Tomato fallback
  const isTomato = crop.toLowerCase().includes('tomato');
  const targetN = isTomato ? 21.0 : 25.0;
  const targetP = isTomato ? 12.5 : 0.0;
  const targetK = isTomato ? 17.5 : 15.0;

  const fertilizers = isFertigation
    ? [
        {
          fertilizerName: 'Water-Soluble NPK 19:19:19',
          nutrientGrade: '19-19-19 (100% Soluble)',
          quantityPerAcreKg: 65.8,
          totalQuantityKg: Math.round(65.8 * areaAcres),
          commercialBags: `${Math.ceil((65.8 * areaAcres) / 25)} bags (25 kg)`,
          nutrientContribution: { N: 12.5, P2O5: 12.5, K2O: 12.5 },
          calculationFormula: `Balanced Target (12.5 kg) ÷ 0.19 = 65.8 kg/acre 19:19:19`,
        },
        {
          fertilizerName: 'Potassium Nitrate (KNO3)',
          nutrientGrade: '13-0-45 (Water Soluble)',
          quantityPerAcreKg: 11.1,
          totalQuantityKg: Math.round(11.1 * areaAcres),
          commercialBags: `${Math.ceil((11.1 * areaAcres) / 25)} bag (25 kg)`,
          nutrientContribution: { N: 1.4, P2O5: 0.0, K2O: 5.0 },
          calculationFormula: `K2O Req (5.0 kg) ÷ 0.45 = 11.1 kg/acre`,
        },
      ]
    : [
        {
          fertilizerName: 'DAP (Di-Ammonium Phosphate)',
          nutrientGrade: '18-46-0',
          quantityPerAcreKg: 27.2,
          totalQuantityKg: Math.round(27.2 * areaAcres),
          commercialBags: `${Math.ceil((27.2 * areaAcres) / 50)} bags (50 kg)`,
          nutrientContribution: { N: 4.9, P2O5: 12.5, K2O: 0.0 },
          calculationFormula: `P2O5 Req (12.5 kg) ÷ 0.46 = 27.2 kg/acre`,
        },
        {
          fertilizerName: 'Urea',
          nutrientGrade: '46-0-0',
          quantityPerAcreKg: 35.0,
          totalQuantityKg: Math.round(35.0 * areaAcres),
          commercialBags: `${Math.ceil((35.0 * areaAcres) / 45)} bags (45 kg)`,
          nutrientContribution: { N: 16.1, P2O5: 0.0, K2O: 0.0 },
          calculationFormula: `Net N Req (16.1 kg) ÷ 0.46 = 35.0 kg/acre`,
        },
        {
          fertilizerName: 'MOP (Muriate of Potash)',
          nutrientGrade: '0-0-60',
          quantityPerAcreKg: 29.2,
          totalQuantityKg: Math.round(29.2 * areaAcres),
          commercialBags: `${Math.ceil((29.2 * areaAcres) / 50)} bags (50 kg)`,
          nutrientContribution: { N: 0.0, P2O5: 0.0, K2O: 17.5 },
          calculationFormula: `K2O Req (17.5 kg) ÷ 0.60 = 29.2 kg/acre`,
        },
      ];

  return {
    status: 'SUCCESS',
    calculatedAt: new Date().toISOString(),
    crop,
    variety: request.variety || 'Arka Rakshak',
    cropStatus: 'PLANTED',
    cropStage: stage,
    cropAgeDays: 45,
    areaAcres,
    soilType: request.soilType || 'Red Loam',
    irrigationMethod: request.irrigationMethod || 'Drip Irrigation',
    isFertigation,
    isSoilTestAdjusted: false,
    soilTestSummary: 'Baseline rule-based recommendation (Soil test data not provided; laboratory soil test recommended for site-specific precision)',
    headline: `Apply ${fertilizers[0].fertilizerName} for ${stage}`,
    actionBadge: `${stage} Dose`,
    recommendationSummary: `For ${crop} at ${stage} across ${areaAcres} acres: Recommended dose supplies ${targetN} kg N, ${targetP} kg P₂O₅, and ${targetK} kg K₂O per acre.`,
    currentStageRecommendation: {
      stage,
      timingDescription: '36 to 65 days after transplanting (peak bloom & fruit development)',
      targetNutrients: { N: targetN, P2O5: targetP, K2O: targetK },
      fertilizers,
      applicationMethod: isFertigation
        ? 'Drip Fertigation (Water-soluble grade dissolved in fertilizer tank)'
        : 'Soil Application (Side-dressing along root zone)',
      splitsCount: isFertigation ? 3 : 1,
      applicationTips: [
        'Maintain steady moisture during fruit setting to maximize fertilizer uptake.',
        'Apply fertilizer in the morning or early evening.',
      ],
    },
    fullCropSchedule: [],
    totalSeasonNutrientsKgAcre: { N: 60.0, P2O5: 50.0, K2O: 50.0 },
    totalSeasonFertilizersTotalKg: {},
    applicationMethod: isFertigation ? 'Drip Fertigation' : 'Soil Application',
    applicationTiming: '36 to 65 days after transplanting',
    applicationTips: [
      'Maintain steady moisture during fruit setting.',
      'Flush drip lines with fresh water after fertigation.',
    ],
    warnings: [],
    reasons: [`Formulated for ${crop} nutrient uptake curves at ${stage} stage.`],
    dataSources: {
      cropProfile: 'ICAR / TNAU Agronomic Benchmark',
      soilTest: 'Regional Baseline (Lab Test Recommended)',
    },
    confidence: 'MEDIUM',
    defaultsUsed: [],
    isDemo: true,
    disclaimer: 'FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.',
  };
}
