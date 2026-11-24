from typing import Optional, List, Dict, Any

try:
    from pydantic import BaseModel, Field
except ImportError:
    class BaseModel:
        def __init__(self, **kwargs):
            for k, v in kwargs.items():
                setattr(self, k, v)

        def model_dump(self):
            result = {}
            for k, v in self.__dict__.items():
                if hasattr(v, "model_dump"):
                    result[k] = v.model_dump()
                elif isinstance(v, list):
                    result[k] = [
                        item.model_dump() if hasattr(item, "model_dump") else item
                        for item in v
                    ]
                elif isinstance(v, dict):
                    result[k] = {
                        dk: dv.model_dump() if hasattr(dv, "model_dump") else dv
                        for dk, dv in v.items()
                    }
                else:
                    result[k] = v
            return result

        def dict(self):
            return self.model_dump()

    def Field(default=None, default_factory=None, **kwargs):
        if default_factory is not None:
            return default_factory()
        return default


class FarmContext(BaseModel):
    name: Optional[str] = Field("My Farm", description="Farm name")
    crop: Optional[str] = Field("Tomato", description="Crop name")
    variety: Optional[str] = Field(None, description="Crop variety")
    cropStage: Optional[str] = Field(None, description="Crop growth stage")
    areaAcres: Optional[float] = Field(None, description="Farm area in acres")
    soilType: Optional[str] = Field(None, description="Soil type")
    irrigationMethod: Optional[str] = Field(None, description="Irrigation method")
    location: Optional[str] = Field(None, description="Location / District")
    state: Optional[str] = Field(None, description="State")


class WeatherContext(BaseModel):
    temperature: Optional[float] = Field(None, description="Current or max temp in °C")
    tempMin: Optional[float] = Field(None, description="Min temp in °C")
    tempMax: Optional[float] = Field(None, description="Max temp in °C")
    rainProbability: Optional[float] = Field(None, description="Rain probability in %")
    rainForecastMm: Optional[float] = Field(None, description="Forecast rain in mm")
    et0Evapotranspiration: Optional[float] = Field(None, description="Reference ET0 in mm/day")
    condition: Optional[str] = Field(None, description="Weather description")
    dataSource: Optional[str] = Field("Open-Meteo", description="Weather data provider")


class SatelliteContext(BaseModel):
    ndvi: Optional[float] = Field(None, description="Normalized Difference Vegetation Index (0 to 1)")
    ndwi: Optional[float] = Field(None, description="Normalized Difference Water Index (-1 to 1, canopy water status)")
    cloudCoverPercent: Optional[float] = Field(None, description="Scene cloud cover %")
    observationDate: Optional[str] = Field(None, description="Acquisition date (YYYY-MM-DD)")
    isDemo: Optional[bool] = Field(False, description="Whether satellite data is demo/synthetic")
    dataSource: Optional[str] = Field("Sentinel-2", description="Satellite imagery provider")


class IrrigationContext(BaseModel):
    recommendation: Optional[str] = Field(None, description="IRRIGATE | MONITOR | SKIP")
    actionTitle: Optional[str] = Field(None, description="Short recommendation action")
    reason: Optional[str] = Field(None, description="Primary explanation")
    netIrrigationMm: Optional[float] = Field(None, description="Net irrigation depth in mm")
    totalWaterLiters: Optional[float] = Field(None, description="Total irrigation volume in liters")
    pumpDurationMinutes: Optional[float] = Field(None, description="Estimated pump duration")
    etcCropWaterDemandMm: Optional[float] = Field(None, description="Crop ETc in mm/day")
    effectiveRainfallMm: Optional[float] = Field(None, description="Effective rainfall in mm")


class FertilizerContext(BaseModel):
    headline: Optional[str] = Field(None, description="Current fertilizer recommendation headline")
    cropStage: Optional[str] = Field(None, description="Stage for recommendation")
    recommendationSummary: Optional[str] = Field(None, description="Agronomic summary")
    nitrogenKgAcre: Optional[float] = Field(None, description="Nitrogen dose kg/acre")
    phosphorusKgAcre: Optional[float] = Field(None, description="Phosphorus dose kg/acre")
    potassiumKgAcre: Optional[float] = Field(None, description="Potassium dose kg/acre")
    isSoilTestAdjusted: Optional[bool] = Field(False, description="Whether soil test values were applied")
    warnings: Optional[List[str]] = Field(default_factory=list, description="Agronomic warnings")


class MarketContext(BaseModel):
    currentModalPrice: Optional[float] = Field(None, description="Latest modal price in INR/quintal")
    trendStatus: Optional[str] = Field(None, description="RISING | FALLING | STABLE | INSUFFICIENT_DATA")
    percentageChange: Optional[float] = Field(None, description="7-day price percentage change")
    sellingDecision: Optional[str] = Field(None, description="SELL_NOW | HOLD | MONITOR")
    marketName: Optional[str] = Field(None, description="APMC Market name")
    isDemo: Optional[bool] = Field(False, description="Whether market data is demo")


class AiAdvisorRequest(BaseModel):
    question: str = Field(..., description="Farmer's natural language query")
    farm: Optional[Dict[str, Any]] = Field(default=None, description="Farm profile data")
    weather: Optional[Dict[str, Any]] = Field(default=None, description="Current weather & forecast")
    satellite: Optional[Dict[str, Any]] = Field(default=None, description="Sentinel-2 vegetation analysis")
    irrigation: Optional[Dict[str, Any]] = Field(default=None, description="Smart irrigation engine output")
    fertilizer: Optional[Dict[str, Any]] = Field(default=None, description="Fertilizer engine output")
    market: Optional[Dict[str, Any]] = Field(default=None, description="Market intelligence engine output")
    preferredLanguage: Optional[str] = Field("English", description="Language for response")


class AiAdvisorResponse(BaseModel):
    status: str = Field("ok", description="'ok' | 'degraded' | 'API_KEY_MISSING' | 'ERROR'")
    answer: str = Field(..., description="Farmer-friendly explanation grounded in FarmGen data")
    summary: str = Field(..., description="Brief one-sentence takeaway")
    keyFactors: List[str] = Field(default_factory=list, description="Key agricultural factors influencing advice")
    dataSources: List[str] = Field(default_factory=list, description="Provenance tags for underlying data")
    warnings: List[str] = Field(default_factory=list, description="Safety cautions and non-warranty disclaimers")
    isDemo: bool = Field(False, description="Whether any underlying inputs are simulated/demo")
    aiStatus: Optional[str] = Field("LIVE", description="LIVE | FALLBACK | API_KEY_MISSING")


class AiAdvisorHealthResponse(BaseModel):
    status: str = Field("ok", description="'ok' | 'degraded'")
    provider: str = Field("Gemini", description="AI Model provider")
    configured: bool = Field(..., description="True if GEMINI_API_KEY is detected")
    reason: Optional[str] = Field(None, description="Error reason if unconfigured")


class DailySummaryRequest(BaseModel):
    farm: Optional[Dict[str, Any]] = Field(default=None, description="Farm profile data")
    weather: Optional[Dict[str, Any]] = Field(default=None, description="Current weather data")
    satellite: Optional[Dict[str, Any]] = Field(default=None, description="Sentinel-2 vegetation data")
    irrigation: Optional[Dict[str, Any]] = Field(default=None, description="Irrigation plan")
    fertilizer: Optional[Dict[str, Any]] = Field(default=None, description="Fertilizer recommendation")
    market: Optional[Dict[str, Any]] = Field(default=None, description="Market data")


class DailySummaryResponse(BaseModel):
    status: str = Field("ok", description="'ok' | 'degraded'")
    summary: str = Field(..., description="Full daily summary text")
    cropStatus: str = Field(..., description="Summary of crop vigor and stage")
    waterStatus: str = Field(..., description="Summary of irrigation decision and rainfall")
    weatherStatus: str = Field(..., description="Summary of forecast conditions")
    marketStatus: str = Field(..., description="Summary of prices and selling posture")
    safetyNote: str = Field(
        "Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.",
        description="Mandatory scientific disclaimer",
    )
    dataSources: List[str] = Field(default_factory=list, description="Sources involved")
    isDemo: bool = Field(False, description="Whether any module data is demo")
