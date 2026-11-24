-- ==============================================================================
-- FarmGen Complete PostgreSQL Database Schema for Supabase
-- Project: dowaixtorrqffamavxoq (FarmGen)
-- Run this in your Supabase SQL Editor: Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Farmers Table
CREATE TABLE IF NOT EXISTS public.farmers (
    farmer_id VARCHAR(64) PRIMARY KEY,
    farmer_name VARCHAR(255) NOT NULL,
    language VARCHAR(10) DEFAULT 'en',
    unit_preference VARCHAR(20) DEFAULT 'metric',
    password_hash VARCHAR(255),
    password_salt VARCHAR(64),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Farms Table
CREATE TABLE IF NOT EXISTS public.farms (
    farm_id VARCHAR(64) PRIMARY KEY,
    farmer_id VARCHAR(64) REFERENCES public.farmers(farmer_id) ON DELETE CASCADE,
    farm_name VARCHAR(255) NOT NULL,
    location VARCHAR(255),
    district VARCHAR(100),
    state VARCHAR(100),
    area_acres DOUBLE PRECISION NOT NULL DEFAULT 4.21,
    area_hectares DOUBLE PRECISION DEFAULT 1.70,
    soil_type VARCHAR(100) DEFAULT 'Red Loam',
    soil_test JSONB,
    crop_status VARCHAR(50) NOT NULL DEFAULT 'PLANTED',
    crop_name VARCHAR(100),
    variety VARCHAR(100),
    sowing_date VARCHAR(50),
    expected_harvest_date VARCHAR(50),
    harvest_date VARCHAR(50),
    growth_stage VARCHAR(100),
    irrigation_method VARCHAR(100) DEFAULT 'Drip Irrigation',
    pump_flow_rate_lph DOUBLE PRECISION,
    boundary_polygon JSONB,
    boundary_geojson JSONB,
    coordinates JSONB,
    is_demo BOOLEAN DEFAULT TRUE,
    warnings JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. App State (Sync active farm & farmer preferences)
CREATE TABLE IF NOT EXISTS public.app_state (
    key VARCHAR(64) PRIMARY KEY,
    value TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Admin Sessions Table
CREATE TABLE IF NOT EXISTS public.admin_sessions (
    token VARCHAR(128) PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- 5. User Sessions Table (Farmers & Administrators)
CREATE TABLE IF NOT EXISTS public.user_sessions (
    token VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    role VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

-- Allow access for public and authenticated roles
DROP POLICY IF EXISTS "Allow all for farmers" ON public.farmers;
CREATE POLICY "Allow all for farmers" ON public.farmers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for farms" ON public.farms;
CREATE POLICY "Allow all for farms" ON public.farms FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for app_state" ON public.app_state;
CREATE POLICY "Allow all for app_state" ON public.app_state FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for admin_sessions" ON public.admin_sessions;
CREATE POLICY "Allow all for admin_sessions" ON public.admin_sessions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for user_sessions" ON public.user_sessions;
CREATE POLICY "Allow all for user_sessions" ON public.user_sessions FOR ALL USING (true) WITH CHECK (true);

-- Seed Initial Verified Demo Farmer
INSERT INTO public.farmers (farmer_id, farmer_name, language, unit_preference)
VALUES ('FARM001', 'Murugan', 'en', 'metric')
ON CONFLICT (farmer_id) DO NOTHING;

-- Seed Initial Farm Parcel
INSERT INTO public.farms (
    farm_id, farmer_id, farm_name, location, district, state,
    area_acres, area_hectares, crop_status, crop_name, variety,
    sowing_date, growth_stage, irrigation_method,
    boundary_polygon
) VALUES (
    'farm-karur-01', 'FARM001', 'Green Valley Farm', 'Karur, Tamil Nadu', 'Karur', 'Tamil Nadu',
    4.21, 1.70, 'PLANTED', 'Tomato', 'PKM-1',
    '2026-08-15', 'Flowering & Fruiting', 'Drip Irrigation',
    '[[10.957, 78.077], [10.960, 78.077], [10.960, 78.082], [10.957, 78.082]]'::jsonb
) ON CONFLICT (farm_id) DO NOTHING;
