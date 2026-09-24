from typing import List, Optional, Any, Dict

try:
    from pydantic import BaseModel, Field
except ImportError:
    class BaseModel:
        def __init__(self, **kwargs):
            for cls in reversed(self.__class__.__mro__):
                for k, v in getattr(cls, "__dict__", {}).items():
                    if not k.startswith("_") and not callable(v):
                        setattr(self, k, v)
            for k, v in kwargs.items():
                setattr(self, k, v)

        def model_dump(self):
            result = {}
            for k, v in self.__dict__.items():
                if hasattr(v, "model_dump"):
                    result[k] = v.model_dump()
                else:
                    result[k] = v
            return result

        def dict(self):
            return self.model_dump()

    def Field(default=None, default_factory=None, **kwargs):
        if default_factory is not None:
            return default_factory()
        return default


class GeoJSONPolygon(BaseModel):
    type: str = "Polygon"
    coordinates: List[List[List[float]]]

class SatelliteLatestRequest(BaseModel):
    boundary: Optional[GeoJSONPolygon] = None
    coordinates: Optional[Any] = None
    maxCloudPercent: Optional[float] = Field(default=20.0, description="Max cloud cover percentage filter")
    days: Optional[int] = Field(default=60, description="Search window in days")
    forceRefresh: Optional[bool] = False
    demo: Optional[bool] = False
    fieldId: Optional[str] = None
    areaAcres: Optional[float] = None

class IndexStatistics(BaseModel):
    mean: float
    min: float
    max: float
    pixelCount: Optional[int] = None
    interpretation: Optional[str] = None
    interpretationLabel: Optional[str] = None
    statusBadge: Optional[str] = None
    label: Optional[str] = None

class SatelliteAnalysisResponse(BaseModel):
    status: str  # "success" | "no_data" | "error"
    imageDate: Optional[str] = None
    formattedImageDate: Optional[str] = None
    cloudPercentage: Optional[float] = None
    searchWindowDays: Optional[int] = 60
    maxCloudPercent: Optional[float] = 20.0
    ndvi: Optional[IndexStatistics] = None
    ndwi: Optional[IndexStatistics] = None
    dataSource: Optional[str] = "Latest Sentinel-2 analysis"
    sourceStatus: Optional[str] = "UNAVAILABLE"
    isDemo: bool = False
    message: Optional[str] = None
    error: Optional[str] = None
    analyzedAt: Optional[str] = None
    fieldId: Optional[str] = None
    areaAcres: Optional[float] = None

class EarthEngineHealthResponse(BaseModel):
    connected: bool
    status: Optional[str] = "EARTH_ENGINE_UNAVAILABLE"
    project: str
    dataset: str = "COPERNICUS/S2_SR_HARMONIZED"
    authMethod: str
    error: Optional[str] = None
    checkedAt: str
