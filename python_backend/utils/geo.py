import math
from typing import List, Any, Optional, Tuple, Dict

def ensure_geojson_lng_lat(coords: List[List[List[float]]]) -> List[List[List[float]]]:
    """
    Ensures coordinates are formatted as GeoJSON standard [lng, lat] (RFC 7946).
    Detects if coordinates were provided as Leaflet [lat, lng] (e.g. in India lat ~6-38, lng ~68-98)
    and flips them to [lng, lat].
    """
    if not coords or len(coords) == 0:
        return coords
    first_ring = coords[0]
    if not first_ring or len(first_ring) == 0:
        return coords

    # Calculate average coordinate values for robust detection
    n = len(first_ring)
    avg_0 = sum(p[0] for p in first_ring) / float(n)
    avg_1 = sum(p[1] for p in first_ring) / float(n)

    # In India: Latitude is ~6-38, Longitude is ~68-98
    # If first component is lat (6-38) and second is lng (68-98), flip to [lng, lat]
    if 6.0 <= avg_0 <= 38.0 and 68.0 <= avg_1 <= 98.0:
        new_coords = []
        for ring in coords:
            new_ring = [[float(p[1]), float(p[0])] for p in ring]
            new_coords.append(new_ring)
        return new_coords

    # Already [lng, lat] or other standard
    return coords

def extract_polygon_coordinates(request_data: Any) -> Optional[List[List[List[float]]]]:
    """
    Extracts and standardizes GeoJSON Polygon coordinates from request payload or FarmState.
    Supports GeoJSON Polygon boundary or raw coordinates array [ [ [lng, lat], ... ] ].
    Ensures the polygon ring is closed (first and last vertex match) and adheres to [lng, lat].
    """
    coords = None
    
    if hasattr(request_data, "boundary_geojson") and request_data.boundary_geojson:
        bg = request_data.boundary_geojson
        if isinstance(bg, dict) and "coordinates" in bg:
            coords = bg["coordinates"]
    elif hasattr(request_data, "boundary_polygon") and request_data.boundary_polygon:
        coords = request_data.boundary_polygon
    elif hasattr(request_data, "boundary") and request_data.boundary:
        coords = request_data.boundary.coordinates if hasattr(request_data.boundary, "coordinates") else request_data.boundary.get("coordinates")
    elif isinstance(request_data, dict):
        if "boundary_geojson" in request_data and request_data["boundary_geojson"]:
            bg = request_data["boundary_geojson"]
            if isinstance(bg, dict) and "coordinates" in bg:
                coords = bg["coordinates"]
        elif "boundary" in request_data and request_data["boundary"]:
            boundary = request_data["boundary"]
            if isinstance(boundary, dict) and "coordinates" in boundary:
                coords = boundary["coordinates"]
        elif "boundary_polygon" in request_data and request_data["boundary_polygon"]:
            coords = request_data["boundary_polygon"]
        elif "boundaryPolygon" in request_data and request_data["boundaryPolygon"]:
            coords = request_data["boundaryPolygon"]
            
    if coords is None:
        if isinstance(request_data, list):
            coords = request_data
        elif hasattr(request_data, "coordinates") and request_data.coordinates:
            coords = request_data.coordinates
        elif isinstance(request_data, dict) and "coordinates" in request_data:
            coords = request_data["coordinates"]

    if not coords or not isinstance(coords, list) or len(coords) == 0:
        return None

    # Handle if single ring was passed as [ [x, y], ... ]
    if len(coords) > 0 and isinstance(coords[0], list) and len(coords[0]) > 0 and isinstance(coords[0][0], (int, float)):
        ring = []
        for pt in coords:
            if len(pt) >= 2:
                ring.append([float(pt[0]), float(pt[1])])
        coords = [ring]

    # Validate coordinate depth
    try:
        ring = coords[0]
        if len(ring) < 3:
            return None
            
        # Ensure closed polygon
        first_pt = ring[0]
        last_pt = ring[-1]
        if first_pt[0] != last_pt[0] or first_pt[1] != last_pt[1]:
            ring.append([first_pt[0], first_pt[1]])
            coords[0] = ring
            
        # Standardize to [lng, lat]
        coords = ensure_geojson_lng_lat(coords)
        return coords
    except Exception:
        return None

def compute_polygon_cache_key(coordinates: List[List[List[float]]], max_cloud: float, days: int) -> str:
    """
    Generates a deterministic cache key from coordinate sample and query parameters.
    """
    try:
        sample = coordinates[0][:3]
        pts_str = ";".join([f"{p[0]:.4f},{p[1]:.4f}" for p in sample])
        return f"{pts_str}_c{max_cloud}_d{days}"
    except Exception:
        return f"poly_c{max_cloud}_d{days}"

def point_in_polygon(point: List[float], polygon_ring: List[List[float]]) -> bool:
    """
    Standard ray-casting algorithm to test if point [x, y] is inside a polygon ring.
    """
    x, y = point[0], point[1]
    inside = False
    n = len(polygon_ring)
    if n < 3:
        return False
    p1x, p1y = polygon_ring[0]
    for i in range(1, n):
        p2x, p2y = polygon_ring[i]
        if y > min(p1y, p2y):
            if y <= max(p1y, p2y):
                if x <= max(p1x, p2x):
                    if p1y != p2y:
                        xinters = (y - p1y) * (p2x - p1x) / (p2y - p1y) + p1x
                    else:
                        xinters = p1x
                    if p1x == p2x or x <= xinters:
                        inside = not inside
        p1x, p1y = p2x, p2y
    return inside

def clip_polygon_to_box(
    polygon_ring: List[List[float]],
    min_x: float,
    min_y: float,
    max_x: float,
    max_y: float,
) -> List[List[float]]:
    """
    Clips a 2D polygon ring [ [lng, lat], ... ] to an axis-aligned bounding box
    using the Sutherland-Hodgman polygon clipping algorithm.
    Returns a closed polygon ring or an empty list if disjoint.
    """
    ring = [p for p in polygon_ring]
    # Remove duplicate closing vertex if present
    if len(ring) > 2 and ring[0][0] == ring[-1][0] and ring[0][1] == ring[-1][1]:
        ring = ring[:-1]

    if len(ring) < 3:
        return []

    def clip_edge(points, inside_fn, intersect_fn):
        out = []
        if not points:
            return out
        s = points[-1]
        for p in points:
            if inside_fn(p):
                if inside_fn(s):
                    out.append(p)
                else:
                    out.append(intersect_fn(s, p))
                    out.append(p)
            elif inside_fn(s):
                out.append(intersect_fn(s, p))
            s = p
        return out

    # Left: x >= min_x
    ring = clip_edge(
        ring,
        lambda p: p[0] >= min_x,
        lambda s, p: [min_x, s[1] + (p[1] - s[1]) * (min_x - s[0]) / (p[0] - s[0]) if p[0] != s[0] else s[1]],
    )
    if len(ring) < 3:
        return []

    # Right: x <= max_x
    ring = clip_edge(
        ring,
        lambda p: p[0] <= max_x,
        lambda s, p: [max_x, s[1] + (p[1] - s[1]) * (max_x - s[0]) / (p[0] - s[0]) if p[0] != s[0] else s[1]],
    )
    if len(ring) < 3:
        return []

    # Bottom: y >= min_y
    ring = clip_edge(
        ring,
        lambda p: p[1] >= min_y,
        lambda s, p: [s[0] + (p[0] - s[0]) * (min_y - s[1]) / (p[1] - s[1]) if p[1] != s[1] else s[0], min_y],
    )
    if len(ring) < 3:
        return []

    # Top: y <= max_y
    ring = clip_edge(
        ring,
        lambda p: p[1] <= max_y,
        lambda s, p: [s[0] + (p[0] - s[0]) * (max_y - s[1]) / (p[1] - s[1]) if p[1] != s[1] else s[0], max_y],
    )
    if len(ring) < 3:
        return []

    # Ensure closed ring
    if ring[0][0] != ring[-1][0] or ring[0][1] != ring[-1][1]:
        ring.append([ring[0][0], ring[0][1]])
    return ring

def compute_polygon_area_sqm(ring: List[List[float]]) -> float:
    """
    Computes projected area in square meters using Shoelace formula on local meters.
    """
    if len(ring) < 4:
        return 0.0
    pts = ring[:-1]
    center_lat = sum(p[1] for p in pts) / len(pts)
    m_per_lat = 110574.0
    m_per_lng = 111320.0 * math.cos(math.radians(center_lat))

    pts_m = [[p[0] * m_per_lng, p[1] * m_per_lat] for p in ring]
    area = 0.0
    for i in range(len(pts_m) - 1):
        area += pts_m[i][0] * pts_m[i + 1][1] - pts_m[i + 1][0] * pts_m[i][1]
    return abs(area) / 2.0


def validate_farm_boundary(
    coords_input: Any,
    max_acres: float = 500.0,
) -> Tuple[bool, str, float, Dict[str, float]]:
    """
    Validates farm boundary polygon geometry for agricultural and geographic sanity.
    Returns:
        (is_valid: bool, error_message: str, area_acres: float, bbox: Dict[str, float])
    """
    coords = extract_polygon_coordinates(coords_input)
    if not coords or len(coords) == 0 or len(coords[0]) < 4:
        return False, "Farm boundary coordinates missing or fewer than 3 vertices.", 0.0, {}

    ring = coords[0]
    pts = ring[:-1] if (len(ring) > 1 and ring[0] == ring[-1]) else ring
    if len(pts) < 3:
        return False, "Farm boundary has fewer than 3 distinct vertices.", 0.0, {}

    min_lng = min(p[0] for p in pts)
    max_lng = max(p[0] for p in pts)
    min_lat = min(p[1] for p in pts)
    max_lat = max(p[1] for p in pts)
    span_lng = max_lng - min_lng
    span_lat = max_lat - min_lat

    bbox = {
        "min_lng": min_lng,
        "min_lat": min_lat,
        "max_lng": max_lng,
        "max_lat": max_lat,
        "span_lng": span_lng,
        "span_lat": span_lat,
    }

    # Geographic boundary check for India: Lat ~6-38, Lng ~68-98
    if min_lat < 6.0 or max_lat > 38.0 or min_lng < 68.0 or max_lng > 98.0:
        return False, f"Farm coordinates out of geographical range for India (lat [{min_lat:.2f}, {max_lat:.2f}], lng [{min_lng:.2f}, {max_lng:.2f}]).", 0.0, bbox

    # Maximum bounding box span check (0.05 degrees is ~5.5 km, far larger than any single agricultural field)
    if span_lng > 0.05 or span_lat > 0.05:
        return False, f"Farm bounding box spans excessive geographic area ({span_lng:.4f}° x {span_lat:.4f}° > 0.05°). Boundary must not encompass entire regions or oceans.", 0.0, bbox

    # Area calculation and sanity check
    area_sqm = compute_polygon_area_sqm(ring)
    area_acres = area_sqm / 4046.8564

    if area_acres < 0.05:
        return False, f"Farm area is too small ({area_acres:.3f} acres < 0.05 acres).", area_acres, bbox

    if area_acres > max_acres:
        return False, f"Farm area exceeds maximum allowable threshold ({area_acres:.2f} acres > {max_acres:.1f} acres).", area_acres, bbox

    return True, "", area_acres, bbox


