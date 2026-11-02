from enum import Enum
from typing import List, Optional, Dict, Any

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
                elif hasattr(v, "value"):
                    result[k] = v.value
                elif isinstance(v, list):
                    result[k] = [
                        item.model_dump() if hasattr(item, "model_dump")
                        else item.value if hasattr(item, "value")
                        else item
                        for item in v
                    ]
                elif isinstance(v, dict):
                    result[k] = {
                        dk: dv.model_dump() if hasattr(dv, "model_dump")
                        else dv.value if hasattr(dv, "value")
                        else dv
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


class WaterStatus(str, Enum):
    ADEQUATE = "ADEQUATE"
    MODERATE = "MODERATE"
    LOW = "LOW"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    UNVERIFIED = "UNVERIFIED"
    UNKNOWN = "UNKNOWN"

class IrrigationPriority(str, Enum):
    LOW = "LOW"
    MONITOR = "MONITOR"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    UNKNOWN = "UNKNOWN"

class SourceStatus(str, Enum):
    REAL_DATA = "REAL_DATA"
    DEMO_DATA = "DEMO_DATA"
    UNAVAILABLE = "UNAVAILABLE"
    USER_PROVIDED = "USER_PROVIDED"
    MODEL_DERIVED = "MODEL_DERIVED"

class WaterZoneGeometry(BaseModel):
    type: str = "Polygon"
    coordinates: List[List[List[float]]]

class WaterZoneProperties(BaseModel):
    zone_id: str = Field(..., description="Unique zone identifier e.g. Z01")
    ndvi: Optional[float] = Field(default=None, description="Normalized Difference Vegetation Index (B8-B4)/(B8+B4)")
    ndmi: Optional[float] = Field(default=None, description="Normalized Difference Moisture Index (B8-B11)/(B8+B11)")
    ndwi: Optional[float] = Field(default=None, description="Backward-compatible alias for NDMI")
    index_name: str = Field(default="NDMI", description="Spectral index name")
    formula: str = Field(default="(B8 - B11) / (B8 + B11)", description="Mathematical formula of spectral index")
    native_resolution_note: str = Field(
        default="B8 NIR native 10m; B11 SWIR-1 native 20m resampled to 10m",
        description="Explicit note distinguishing native resolution from composite resampling",
    )
    water_status: WaterStatus = Field(default=WaterStatus.UNKNOWN, description="Canopy water status indicator")
    irrigation_priority: IrrigationPriority = Field(default=IrrigationPriority.UNKNOWN, description="Spatial irrigation priority level")
    recommendation: str = Field(..., description="Actionable agronomic guidance for this zone")
    analysis_date: Optional[str] = Field(default=None, description="ISO date of satellite acquisition or analysis")
    data_source: str = Field(default="Sentinel-2 / Google Earth Engine", description="Satellite / analysis origin")
    source_status: SourceStatus = Field(default=SourceStatus.UNAVAILABLE, description="Real, demo, or unavailable tag")
    sourceStatus: Optional[str] = Field(default=None, description="CamelCase alias for source_status")
    dataSource: Optional[str] = Field(default=None, description="CamelCase alias for data_source")
    isDemo: Optional[bool] = Field(default=None, description="Boolean flag indicating demo mode")
    is_demo: Optional[bool] = Field(default=None, description="Snake_case boolean flag indicating demo mode")
    ndvi_previous: Optional[float] = Field(default=None, description="Prior cycle NDVI if temporal history exists")
    ndmi_previous: Optional[float] = Field(default=None, description="Prior cycle NDMI if temporal history exists")
    ndwi_previous: Optional[float] = Field(default=None, description="Prior cycle NDWI alias if temporal history exists")
    ndvi_change: Optional[float] = Field(default=None, description="Temporal delta: current_ndvi - previous_ndvi")
    ndmi_change: Optional[float] = Field(default=None, description="Temporal delta: current_ndmi - previous_ndmi")
    ndwi_change: Optional[float] = Field(default=None, description="Temporal delta NDWI alias")
    previous_data_available: bool = Field(default=False, description="Whether previous imagery was available for comparison")
    area_sqm: Optional[float] = Field(default=None, description="Zone area in square meters")
    area_acres: Optional[float] = Field(default=None, description="Zone area in acres")
    water_status_indicator: Optional[str] = Field(default=None, description="Vegetation / canopy hydration label")
    soil_moisture_claim: str = Field(
        default="NDMI is a vegetation/canopy water-status indicator (B8 NIR & B11 SWIR-1) and is not volumetric soil moisture or a direct soil-moisture percentage. Zone ratings represent relative intra-field canopy moisture variations, not calibrated root-zone drought.",
        description="Scientific disclaimer distinguishing canopy water status from soil moisture",
    )

class WaterZoneFeature(BaseModel):
    type: str = "Feature"
    geometry: Dict[str, Any]
    properties: WaterZoneProperties

class WaterZoneSummary(BaseModel):
    total_zones: int = 0
    priority_counts: Dict[str, int] = Field(default_factory=dict)
    status_counts: Dict[str, int] = Field(default_factory=dict)
    mean_ndvi: Optional[float] = None
    mean_ndmi: Optional[float] = None
    mean_ndwi: Optional[float] = None

class WaterZoneResponse(BaseModel):
    type: str = "FeatureCollection"
    features: List[WaterZoneFeature] = Field(default_factory=list)
    farm_id: str
    farm_name: str
    crop_status: str
    crop_name: Optional[str] = None
    variety: Optional[str] = None
    growth_stage: Optional[str] = None
    zone_size_meters: int = 10
    index_name: str = "NDMI"
    formula: str = "(B8 - B11) / (B8 + B11)"
    analysis_date: Optional[str] = None
    data_source: str = "Sentinel-2 / Google Earth Engine"
    source_status: str = SourceStatus.UNAVAILABLE.value
    sourceStatus: Optional[str] = None
    dataSource: Optional[str] = None
    isDemo: Optional[bool] = None
    is_demo: Optional[bool] = None
    message: Optional[str] = None
    summary: Optional[WaterZoneSummary] = None
    evidence: Optional[Dict[str, Any]] = None
    boundary: Optional[Dict[str, Any]] = None
    boundary_coordinates: Optional[List[List[float]]] = None
    area_acres: Optional[float] = None
    area_sqm: Optional[float] = None

class WaterZoneHealthResponse(BaseModel):
    status: str = "ok"
    service: str = "FarmGen Water-Zone Mapping Service"
    earth_engine_connected: bool
    dataset: str = "COPERNICUS/S2_SR_HARMONIZED"
    default_zone_size_meters: int = 10
    timestamp: str
