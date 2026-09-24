export interface DailyScheduleItem {
  date: string; // e.g. "24 Aug"
  dayName: string; // "Today", "Tomorrow", "Wed", etc.
  isoDate: string; // "2026-08-24"
  tempMax: number;
  tempMin: number;
  rainMm: number;
  rainProbability: number;
  referenceEt0Mm: number;
  cropEtcMm: number;
  effectiveRainMm: number;
  netIrrigationMm: number;
  grossIrrigationMm: number;
  waterVolumeLiters: number;
  dripRunTimeMinutes?: number | null;
  dripRunTimeFormatted: string;
  action: 'IRRIGATE' | 'SKIP_RAIN' | 'REDUCE' | 'REST';
  statusBadge: string;
  timeWindow: string;
  advisoryNote: string;
}

export interface TodayIrrigationRecommendation {
  action: 'IRRIGATE_TODAY' | 'SKIP_TODAY' | 'MINIMAL_TODAY';
  actionBadge: string;
  headline: string;
  waterVolumeLiters: number;
  waterVolumeMm: number;
  dripRunTimeMinutes?: number | null;
  dripRunTimeFormatted: string;
  optimalTimeWindow: string;
  urgency: 'NORMAL' | 'HIGH' | 'LOW';
  irrigationStatusText: string;
  advisory: string;
  fertigationTip?: string | null;
  weatherFactor: string;
}

export interface IrrigationSavingsMetrics {
  litersSavedVsFlood: number;
  percentWaterSaved: number;
  powerSavedKwh: number;
  costSavingsInr: number;
}

export interface CanopyWaterStatus {
  ndwiValue?: number | null;
  statusLabel: string;
  waterStressLevel: string;
  waterStressFactor: number;
  interpretation: string;
  isCalibratedSoilMoisture: boolean;
}

export interface SmartIrrigationPlan {
  status: 'success' | 'error';
  calculatedAt: string;
  crop: string;
  cropVariety: string;
  cropStage: string;
  cropStageCalculation?: {
    cropAgeDays: number;
    estimatedStage: string;
    stageKey: string;
    stageKc: number;
  } | null;
  cropCoefficientKc: number;
  soilType: string;
  irrigationMethod: string;
  areaAcres: number;
  referenceEt0Mm: number;
  cropEvapotranspirationEtcMm: number;
  effectiveRainfallMm: number;
  canopyWaterStatus: CanopyWaterStatus;
  waterStressIndex: number;
  waterStressLabel: string;
  pumpFlowRateLph?: number | null;
  pumpFlowProvided: boolean;
  rainSkipThresholds?: {
    minRainMm: number;
    minRainProb: number;
  };
  todayRecommendation: TodayIrrigationRecommendation;
  weeklySchedule: DailyScheduleItem[];
  savingsMetrics: IrrigationSavingsMetrics;
  dataSources: {
    weatherSource: string;
    satelliteSource: string;
    satelliteStatus: string;
    agronomicModel: string;
    effectiveRainfallModel: string;
  };
  confidence: string;
  defaultsUsed: string[];
  isDemo: boolean;
  formulaUsed: string;
}

export interface IrrigationPlanParams {
  farmId?: string;
  farmName?: string;
  crop?: string;
  cropVariety?: string;
  cropStage?: string;
  sowingDate?: string;
  areaAcres?: number;
  soilType?: string;
  irrigationMethod?: string;
  emitterDischargeLph?: number;
  pumpFlowRateLph?: number | null;
  minRainSkipMm?: number;
  minRainProbSkip?: number;
  satelliteNdwi?: number | null;
  satelliteNdvi?: number | null;
  forecast?: Array<{
    date?: string;
    dayName?: string;
    isoDate?: string;
    tempMax?: number;
    tempMin?: number;
    precipitationSum?: number;
    rainProb?: number;
    et0Evapotranspiration?: number;
    condition?: string;
  }>;
  demo?: boolean;
}
