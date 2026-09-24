from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class SoilTestValues(BaseModel):
    nitrogenKgHa: Optional[float] = Field(None, description="Available Soil Nitrogen in kg/ha")
    phosphorusKgHa: Optional[float] = Field(None, description="Available Soil Phosphorus (P2O5) in kg/ha")
    potassiumKgHa: Optional[float] = Field(None, description="Available Soil Potassium (K2O) in kg/ha")
    soilPh: Optional[float] = Field(None, description="Soil pH reading (0-14)")

class PreviousFertilizerInfo(BaseModel):
    appliedRecently: bool = False
    fertilizerName: Optional[str] = None
    appliedDate: Optional[str] = None
    approxQuantityKg: Optional[float] = None
    notes: Optional[str] = None

class FertilizerRecommendationRequest(BaseModel):
    crop: Optional[str] = Field("Tomato", description="Crop name (e.g., Tomato, Sugarcane, Maize, Rice, Cotton, Chilli, Groundnut)")
    variety: Optional[str] = Field(None, description="Crop variety (e.g., Arka Rakshak, Co 86032)")
    cropStatus: Optional[str] = Field("PLANTED", description="Crop status: PLANTED, NOT_PLANTED, or HARVESTED")
    sowingDate: Optional[str] = Field(None, description="Sowing or transplanting date (YYYY-MM-DD)")
    cropStage: Optional[str] = Field(None, description="Current growth stage (e.g., Basal, Vegetative, Flowering & Fruit Setting, Maturity)")
    areaAcres: Optional[float] = Field(4.2, description="Farm area in acres")
    soilType: Optional[str] = Field("Red Loam", description="Soil texture type")
    irrigationMethod: Optional[str] = Field("Drip Irrigation", description="Irrigation method")
    isFertigation: Optional[bool] = Field(False, description="Whether fertilizer is applied via drip fertigation")
    previousFertilizer: Optional[PreviousFertilizerInfo] = None
    soilTest: Optional[SoilTestValues] = None
    satelliteNdvi: Optional[float] = Field(None, description="Sentinel-2 NDVI for canopy vigor context")
    satelliteNdwi: Optional[float] = Field(None, description="Sentinel-2 NDWI for canopy moisture context")
    farmerNotes: Optional[str] = None
    demo: Optional[bool] = False

class NutrientRequirement(BaseModel):
    nitrogenN: float = Field(..., description="N requirement in kg/acre")
    phosphorusP2O5: float = Field(..., description="P2O5 requirement in kg/acre")
    potassiumK2O: float = Field(..., description="K2O requirement in kg/acre")
    basis: str = Field("Standard ICAR/TNAU recommendation profile")

class FertilizerComponent(BaseModel):
    fertilizerName: str = Field(..., description="Commercial fertilizer name (e.g., Urea, DAP, MOP, 19:19:19)")
    nutrientGrade: str = Field(..., description="N:P:K nutrient composition grade")
    quantityPerAcreKg: float = Field(..., description="Calculated dose in kg/acre")
    totalQuantityKg: float = Field(..., description="Total dose for entire farm area in kg")
    commercialBags: Optional[str] = Field(None, description="Estimated commercial bag count (e.g., '3 bags (45 kg)')")
    nutrientContribution: Dict[str, float] = Field(..., description="Nutrients supplied: {'N': X, 'P2O5': Y, 'K2O': Z} in kg/acre")
    calculationFormula: str = Field(..., description="Transparent mathematical breakdown")

class FertilizerScheduleItem(BaseModel):
    stage: str
    timingDescription: str
    targetNutrients: Dict[str, float]
    fertilizers: List[FertilizerComponent]
    applicationMethod: str
    splitsCount: int
    applicationTips: List[str]

class FertilizerRecommendationResponse(BaseModel):
    status: str = Field("SUCCESS", description="SUCCESS, NOT_PLANTED, HARVESTED, or ERROR")
    calculatedAt: str
    crop: Optional[str] = None
    variety: Optional[str] = None
    cropStatus: str
    cropStage: Optional[str] = None
    cropAgeDays: Optional[int] = None
    areaAcres: float
    soilType: str
    irrigationMethod: str
    isFertigation: bool
    isSoilTestAdjusted: bool
    soilTestSummary: Optional[str] = None
    
    # Recommendation overview
    headline: str
    actionBadge: str
    recommendationSummary: str
    currentStageRecommendation: Optional[FertilizerScheduleItem] = None
    fullCropSchedule: List[FertilizerScheduleItem] = []
    totalSeasonNutrientsKgAcre: Dict[str, float] = {}
    totalSeasonFertilizersTotalKg: Dict[str, float] = {}
    
    # Agronomic guidance
    applicationMethod: str
    applicationTiming: str
    applicationTips: List[str] = []
    warnings: List[str] = []
    reasons: List[str] = []
    
    # Metadata & Provenance
    dataSources: Dict[str, str] = {}
    confidence: str = "MEDIUM" # HIGH, MEDIUM, LOW
    defaultsUsed: List[str] = []
    isDemo: bool = False
    disclaimer: str = "FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional."
