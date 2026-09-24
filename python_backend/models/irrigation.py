from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class DailyForecastInput(BaseModel):
    date: Optional[str] = None
    dayName: Optional[str] = None
    isoDate: Optional[str] = None
    tempMax: Optional[float] = None
    tempMin: Optional[float] = None
    precipitationSum: Optional[float] = None
    rainProb: Optional[float] = None
    et0Evapotranspiration: Optional[float] = None
    condition: Optional[str] = None

class IrrigationPlanRequest(BaseModel):
    farmId: Optional[str] = "green-valley-farm"
    farmName: Optional[str] = "Green Valley Farm"
    crop: Optional[str] = None
    cropVariety: Optional[str] = None
    cropStage: Optional[str] = None
    sowingDate: Optional[str] = None
    areaAcres: Optional[float] = None
    soilType: Optional[str] = None
    irrigationMethod: Optional[str] = None
    emitterDischargeLph: Optional[float] = None
    drippersPerPlant: Optional[int] = None
    plantCount: Optional[int] = None
    pumpFlowRateLph: Optional[float] = None  # None if not measured/provided by user
    minRainSkipMm: Optional[float] = 5.0
    minRainProbSkip: Optional[int] = 60
    currentWeather: Optional[Dict[str, Any]] = None
    forecast: Optional[List[DailyForecastInput]] = None
    satelliteNdwi: Optional[float] = None
    satelliteNdvi: Optional[float] = None
    demo: Optional[bool] = False

class DailyScheduleItem(BaseModel):
    date: str
    dayName: str
    isoDate: str
    tempMax: float
    tempMin: float
    rainMm: float
    rainProbability: int
    referenceEt0Mm: float
    cropEtcMm: float
    effectiveRainMm: float
    netIrrigationMm: float
    grossIrrigationMm: float
    waterVolumeLiters: int
    dripRunTimeMinutes: Optional[int] = None
    dripRunTimeFormatted: str
    action: str  # "IRRIGATE", "SKIP_RAIN", "REDUCE", "REST"
    statusBadge: str
    timeWindow: str
    advisoryNote: str

class TodayRecommendation(BaseModel):
    action: str  # "IRRIGATE_TODAY", "SKIP_TODAY", "MINIMAL_TODAY"
    actionBadge: str
    headline: str
    waterVolumeLiters: int
    waterVolumeMm: float
    dripRunTimeMinutes: Optional[int] = None
    dripRunTimeFormatted: str
    optimalTimeWindow: str
    urgency: str  # "NORMAL", "HIGH", "LOW"
    irrigationStatusText: str
    advisory: str
    fertigationTip: Optional[str] = None
    weatherFactor: str

class SavingsMetrics(BaseModel):
    litersSavedVsFlood: int
    percentWaterSaved: int
    powerSavedKwh: float
    costSavingsInr: float

class CanopyWaterStatus(BaseModel):
    ndwiValue: Optional[float] = None
    statusLabel: str
    waterStressLevel: str
    waterStressFactor: float
    interpretation: str
    isCalibratedSoilMoisture: bool = False

class IrrigationPlanResponse(BaseModel):
    status: str
    calculatedAt: str
    crop: str
    cropVariety: str
    cropStage: str
    cropStageCalculation: Optional[Dict[str, Any]] = None
    cropCoefficientKc: float
    soilType: str
    irrigationMethod: str
    areaAcres: float
    referenceEt0Mm: float
    cropEvapotranspirationEtcMm: float
    effectiveRainfallMm: float
    canopyWaterStatus: CanopyWaterStatus
    waterStressIndex: float
    waterStressLabel: str
    pumpFlowRateLph: Optional[float] = None
    pumpFlowProvided: bool
    rainSkipThresholds: Dict[str, Any]
    todayRecommendation: TodayRecommendation
    weeklySchedule: List[DailyScheduleItem]
    savingsMetrics: SavingsMetrics
    dataSources: Dict[str, str]
    confidence: str
    defaultsUsed: List[str]
    isDemo: bool
    formulaUsed: str
