from typing import List, Optional, Dict, Any

try:
    from pydantic import BaseModel, Field
except ImportError:
    class BaseModel:
        def __init__(self, **kwargs):
            for k, v in kwargs.items():
                setattr(self, k, v)
        def model_dump(self):
            return {
                k: (v.model_dump() if hasattr(v, "model_dump") else v)
                for k, v in self.__dict__.items()
            }
        def dict(self):
            return self.model_dump()

    def Field(default=None, default_factory=None, **kwargs):
        if default_factory is not None:
            return default_factory()
        return default

class MarketPriceRequest(BaseModel):
    crop: str = Field(..., description="Crop or commodity name, e.g., 'Tomato', 'Maize'")
    state: Optional[str] = Field("Tamil Nadu", description="State name")
    district: Optional[str] = Field(None, description="District name, e.g., 'Karur', 'Erode'")
    market: Optional[str] = Field(None, description="APMC Market name")
    days: int = Field(7, ge=1, le=90, description="Observation days for trend analysis")
    limit: int = Field(50, ge=1, le=200, description="Maximum records to retrieve")
    demo: bool = Field(False, description="Whether to request demo/simulated data")
    forceRefresh: bool = Field(False, description="Bypass in-memory cache")

class MarketPriceRecord(BaseModel):
    date: str = Field(..., description="Normalized arrival date (YYYY-MM-DD)")
    market: str = Field(..., description="APMC Market name")
    district: Optional[str] = Field(None, description="District")
    state: Optional[str] = Field(None, description="State")
    commodity: str = Field(..., description="Crop/commodity name")
    variety: Optional[str] = Field(None, description="Variety name")
    minPrice: float = Field(..., description="Minimum recorded price in INR/quintal")
    maxPrice: float = Field(..., description="Maximum recorded price in INR/quintal")
    modalPrice: float = Field(..., description="Modal (most frequent) price in INR/quintal")
    unit: str = Field("INR/quintal", description="Unit of quotation")

class MarketTrend(BaseModel):
    trendPeriodDays: int = Field(7, description="Number of days covered by trend analysis")
    trendStatus: str = Field(..., description="RISING | FALLING | STABLE | INSUFFICIENT_DATA")
    currentModalPrice: float = Field(..., description="Most recent modal price in INR/quintal")
    previousModalPrice: Optional[float] = Field(None, description="Starting modal price of trend window")
    averagePrice: float = Field(..., description="Average modal price across observation window")
    minPrice: float = Field(..., description="Lowest modal price across observation window")
    maxPrice: float = Field(..., description="Highest modal price across observation window")
    absoluteChange: float = Field(..., description="Absolute price change in INR/quintal")
    percentageChange: float = Field(..., description="Percentage price change")
    trendDirection: str = Field("neutral", description="'up' | 'down' | 'neutral'")
    historicalDataPoints: int = Field(..., description="Number of historical price records evaluated")

class MarketComparison(BaseModel):
    totalMarketsFound: int = Field(0, description="Number of distinct APMC markets analyzed")
    bestMarket: Optional[str] = Field(None, description="Market with highest observed modal price")
    bestModalPrice: Optional[float] = Field(None, description="Highest observed modal price in INR/quintal")
    lowestMarket: Optional[str] = Field(None, description="Market with lowest observed modal price")
    lowestModalPrice: Optional[float] = Field(None, description="Lowest observed modal price in INR/quintal")
    averageMarketPrice: Optional[float] = Field(None, description="Average modal price across all markets")
    note: str = Field(
        "Highest observed modal price among returned markets.",
        description="Non-directive informational label"
    )
    marketSummaries: List[Dict[str, Any]] = Field(default_factory=list, description="Per-market price summary")

class MarketDecision(BaseModel):
    decision: str = Field(..., description="SELL_NOW | HOLD | MONITOR | INSUFFICIENT_DATA")
    confidence: str = Field("MEDIUM", description="HIGH | MEDIUM | LOW")
    reason: str = Field(..., description="Concise rule-based rationale")
    explanation: str = Field(..., description="Farmer-friendly non-guaranteed explanation")
    supportingData: Dict[str, Any] = Field(default_factory=dict, description="Key metrics supporting the signal")

class MarketPriceResponse(BaseModel):
    status: str = Field("ok", description="ok | error | NO_DATA | CROP_REQUIRED | MARKET_API_KEY_MISSING")
    dataStatus: str = Field("REAL_DATA", description="REAL_DATA | DEMO_DATA | NO_DATA | UNAVAILABLE")
    dataSource: str = Field("DATA_GOV_INDIA", description="DATA_GOV_INDIA | DEMO_DATA | UNAVAILABLE")
    isDemo: bool = Field(False, description="True only if using simulated/demo data")
    dataSources: Dict[str, str] = Field(
        default_factory=lambda: {"market": "DATA_GOV_INDIA", "status": "REAL_DATA"},
        description="Attribution metadata"
    )
    crop: str = Field(..., description="Crop/commodity name")
    state: Optional[str] = Field(None, description="State")
    district: Optional[str] = Field(None, description="District")
    market: Optional[str] = Field(None, description="Market")
    prices: List[MarketPriceRecord] = Field(default_factory=list, description="Chronological price records")
    trend: Optional[MarketTrend] = Field(None, description="Price trend metrics")
    comparison: Optional[MarketComparison] = Field(None, description="Multi-market comparison")
    recommendation: Optional[MarketDecision] = Field(None, description="Deterministic selling recommendation")
    disclaimer: str = Field(
        "Market intelligence and selling indicators are decision-support aids based on reported APMC mandi rates. "
        "FarmGen does not guarantee future prices, arrival volumes, or commercial margins. "
        "Farmers should verify local mandi conditions and transport logistics before dispatch.",
        description="Agronomic & commercial disclaimer"
    )
    lastUpdated: str = Field(..., description="ISO timestamp or date of last available record")

class MarketHealthResponse(BaseModel):
    status: str = Field("ok", description="Health status")
    service: str = Field("FarmGen Market Intelligence Engine", description="Service title")
    apiKeyConfigured: bool = Field(..., description="Whether DATA_GOV_API_KEY is present")
    apiKeyStatus: str = Field(..., description="DETECTED | MISSING")
    apiConnection: str = Field(..., description="CONNECTED | NOT_CONNECTED | UNAVAILABLE")
    cacheStatus: Dict[str, Any] = Field(default_factory=dict, description="Cache statistics")
