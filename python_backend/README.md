# FarmGen Python Backend & Earth Engine Service

Agricultural Decision Support Backend for FarmGen, powered by **FastAPI**, **Google Earth Engine Python SDK (`earthengine-api`)**, and **Sentinel-2 Level-2A (`COPERNICUS/S2_SR_HARMONIZED`)**.

---

## 🏗️ Architecture

```
React Frontend (Vite)
        │  (Proxy / API requests)
        ▼
FastAPI Python Backend (python_backend/)
        │  (ee.Initialize & Region Reducer)
        ▼
Google Earth Engine (Project: farmgen-506015)
        │  (COPERNICUS/S2_SR_HARMONIZED)
        ▼
Sentinel-2 Multispectral Indices (NDVI & NDWI)
```

- **NDVI Calculation**: `(B8 - B4) / (B8 + B4)` (NIR and Red)
- **NDWI Calculation**: `(B3 - B8) / (B3 + B8)` (Green and NIR)
- **Cloud Masking**: Sentinel-2 `QA60` mask & `CLOUDY_PIXEL_PERCENTAGE <= 20%`
- **Dynamic Search Window**: Configurable dynamic acquisition window (default 60 days)

---

## 🚀 Local Development Setup

### 1. Install Dependencies
```bash
cd python_backend
pip install -r requirements.txt
```

### 2. Authenticate Earth Engine Locally
Run the official Google Earth Engine CLI authentication flow with your Google account:
```bash
earthengine authenticate
```
This opens a Google login window in your browser and stores credentials securely in `~/.config/earthengine/credentials`.

### 3. Verify Earth Engine Connectivity
Run the built-in verification script:
```bash
python test_earth_engine.py
```
Expected output:
```text
Testing Google Earth Engine connection for project: farmgen-506015...
✅ Earth Engine connection successful
Project ID: farmgen-506015
Earth Engine SDK is initialized and ready for Sentinel-2 queries.
```

### 4. Start the FastAPI Backend
```bash
uvicorn python_backend.main:app --reload --host 0.0.0.0 --port 8001
```
Or directly via Python:
```bash
python python_backend/main.py 8001
```

---

## 📡 API Endpoints

### `GET /api/health`
Checks server health.
```json
{
  "status": "ok",
  "service": "FarmGen Python Backend"
}
```

### `GET /api/satellite/health`
Verifies Earth Engine SDK readiness and connection to project `farmgen-506015`.
```json
{
  "connected": true,
  "project": "farmgen-506015",
  "dataset": "COPERNICUS/S2_SR_HARMONIZED",
  "authMethod": "Service Account / ADC",
  "error": null,
  "checkedAt": "2026-08-24T14:30:00Z"
}
```

### `POST /api/satellite/latest`
Processes farm boundary polygon and returns field-level vegetation (NDVI) and moisture (NDWI) indices.

**Request Payload:**
```json
{
  "boundary": {
    "type": "Polygon",
    "coordinates": [
      [
        [78.0805, 10.9585],
        [78.0832, 10.9592],
        [78.0841, 10.9568],
        [78.0818, 10.9555],
        [78.0801, 10.9570],
        [78.0805, 10.9585]
      ]
    ]
  ],
  "maxCloudPercent": 20.0,
  "days": 60,
  "demo": false
}
```

---

## 🔒 Production Deployment (Render)

When deploying the Python backend to Render:

1. **Environment Variables**:
   - `PORT`: Automatically provided by Render.
   - `EARTH_ENGINE_PROJECT`: Set to `farmgen-506015`.
   - `EARTH_ENGINE_SERVICE_ACCOUNT_KEY`: Paste the full JSON string of your Google Cloud Service Account key (with Earth Engine Resource User / Earth Engine Viewer role).

2. **Security Best Practices**:
   - **Never** commit Google Cloud service account keys or private keys to Git.
   - **Never** expose Earth Engine private keys to the frontend React bundle or `VITE_*` variables.
   - All Earth Engine computations remain strictly server-side in Python.
