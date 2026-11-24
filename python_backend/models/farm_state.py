from enum import Enum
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

    def Field(default=None, **kwargs):
        return default

class CropLifecycleStatus(str, Enum):
    NOT_PLANTED = "NOT_PLANTED"
    PLANTED = "PLANTED"
    HARVESTED = "HARVESTED"

class CropDetail(BaseModel):
    name: Optional[str] = None
    variety: Optional[str] = None
    sowing_date: Optional[str] = None
    expected_harvest_date: Optional[str] = None
    harvest_date: Optional[str] = None
    growth_stage: Optional[str] = None
    crop_age_days: Optional[int] = None

class FarmState(BaseModel):
    farm_id: str = "farm-karur-01"
    farm_name: str = "Green Valley Farm"
    location: str = "Karur, Tamil Nadu"
    district: Optional[str] = "Karur"
    state: Optional[str] = "Tamil Nadu"
    area_acres: float = 4.21
    area_hectares: Optional[float] = 1.70
    boundary_geojson: Optional[Dict[str, Any]] = None
    boundary_polygon: Optional[List[List[float]]] = None
    coordinates: Optional[Dict[str, float]] = None
    soil_type: str = "Red Loam"
    soil_test: Optional[Dict[str, Any]] = None
    crop_status: str = CropLifecycleStatus.PLANTED.value
    crop_name: Optional[str] = "Tomato"
    variety: Optional[str] = "Arka Rakshak (Hybrid)"
    sowing_date: Optional[str] = "2026-07-15"
    expected_harvest_date: Optional[str] = "2026-10-30"
    harvest_date: Optional[str] = None
    growth_stage: Optional[str] = "Flowering & Fruit Setting"
    irrigation_method: str = "Drip Irrigation"
    pump_flow_rate_lph: Optional[float] = 4500.0
    crop: Optional[CropDetail] = None
    irrigation_enabled: bool = True
    fertilizer_enabled: bool = True
    crop_health_enabled: bool = True
    market_enabled: bool = True
    warnings: List[str] = Field(default_factory=list)
    is_demo: bool = True
    farmer_id: Optional[str] = "FARM001"
    updated_at: Optional[str] = None

class FarmStateUpdateRequest(BaseModel):
    farm_id: Optional[str] = None
    farmer_id: Optional[str] = None
    farm_name: Optional[str] = None
    location: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    area_acres: Optional[float] = None
    soil_type: Optional[str] = None
    soil_test: Optional[Dict[str, Any]] = None
    crop_status: Optional[str] = None
    crop_name: Optional[str] = None
    variety: Optional[str] = None
    sowing_date: Optional[str] = None
    expected_harvest_date: Optional[str] = None
    harvest_date: Optional[str] = None
    growth_stage: Optional[str] = None
    irrigation_method: Optional[str] = None
    pump_flow_rate_lph: Optional[float] = None
    boundary_polygon: Optional[List[List[float]]] = None
    coordinates: Optional[Dict[str, float]] = None
    is_demo: Optional[bool] = None

class FarmerProfile(BaseModel):
    farmer_id: str = "FARM001"
    farmer_name: str = "Murugan"
    language: str = "en"
    unit_preference: str = "metric"
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class FarmerLoginRequest(BaseModel):
    farmer_id: str
    farmer_name: Optional[str] = None
