export interface SoilTestValues {
  nitrogenKgHa?: number | null;
  phosphorusKgHa?: number | null;
  potassiumKgHa?: number | null;
  soilPh?: number | null;
}

export interface PreviousFertilizerInfo {
  appliedRecently: boolean;
  fertilizerName?: string;
  appliedDate?: string;
  approxQuantityKg?: number;
  notes?: string;
}

export interface FertilizerRecommendationRequest {
  crop?: string;
  variety?: string;
  cropStatus?: 'PLANTED' | 'NOT_PLANTED' | 'HARVESTED';
  sowingDate?: string;
  cropStage?: string;
  areaAcres?: number;
  soilType?: string;
  irrigationMethod?: string;
  isFertigation?: boolean;
  previousFertilizer?: PreviousFertilizerInfo;
  soilTest?: SoilTestValues;
  satelliteNdvi?: number;
  satelliteNdwi?: number;
  farmerNotes?: string;
  demo?: boolean;
}

export interface FertilizerComponent {
  fertilizerName: string;
  nutrientGrade: string;
  quantityPerAcreKg: number;
  totalQuantityKg: number;
  commercialBags?: string;
  nutrientContribution: {
    N: number;
    P2O5: number;
    K2O: number;
  };
  calculationFormula: string;
}

export interface FertilizerScheduleItem {
  stage: string;
  timingDescription: string;
  targetNutrients: {
    N: number;
    P2O5: number;
    K2O: number;
  };
  fertilizers: FertilizerComponent[];
  applicationMethod: string;
  splitsCount: number;
  applicationTips: string[];
}

export interface FertilizerRecommendationResponse {
  status: 'SUCCESS' | 'NOT_PLANTED' | 'HARVESTED' | 'ERROR';
  calculatedAt: string;
  crop?: string;
  variety?: string;
  cropStatus: string;
  cropStage?: string;
  cropAgeDays?: number | null;
  areaAcres: number;
  soilType: string;
  irrigationMethod: string;
  isFertigation: boolean;
  isSoilTestAdjusted: boolean;
  soilTestSummary?: string | null;

  // Recommendation overview
  headline: string;
  actionBadge: string;
  recommendationSummary: string;
  currentStageRecommendation?: FertilizerScheduleItem | null;
  fullCropSchedule: FertilizerScheduleItem[];
  totalSeasonNutrientsKgAcre: {
    N?: number;
    P2O5?: number;
    K2O?: number;
  };
  totalSeasonFertilizersTotalKg: Record<string, number>;

  // Agronomic guidance
  applicationMethod: string;
  applicationTiming: string;
  applicationTips: string[];
  warnings: string[];
  reasons: string[];

  // Metadata & Provenance
  dataSources: Record<string, string>;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  defaultsUsed: string[];
  isDemo: boolean;
  disclaimer: string;
}
