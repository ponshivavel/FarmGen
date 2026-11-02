-- ==============================================================================
-- FarmGen Production Security Hardening & Zero-Trust RLS Migration
-- Target: Supabase PostgreSQL (Project dowaixtorrqffamavxoq)
-- Purpose: 
--   1. Create missing tables: admin_market_rates, buyers, buyer_listings, buyer_orders.
--   2. Revoke all permissive 'Allow all' policies with USING (true) WITH CHECK (true).
--   3. Enforce Attribute-Based Access Control (ABAC) with strict tenant isolation.
--   4. Prevent anonymous farmer record creation, modification, and data harvesting.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Create Missing Marketplace & Admin Tables If Not Exists
-- ------------------------------------------------------------------------------

-- Admin Managed Reference Market Rates
CREATE TABLE IF NOT EXISTS public.admin_market_rates (
    rate_id VARCHAR(64) PRIMARY KEY,
    crop VARCHAR(100) NOT NULL,
    market VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    state VARCHAR(100) DEFAULT 'Tamil Nadu',
    modal_price DOUBLE PRECISION NOT NULL,
    min_price DOUBLE PRECISION,
    max_price DOUBLE PRECISION,
    unit VARCHAR(50) DEFAULT 'INR/quintal',
    currency VARCHAR(10) DEFAULT 'INR',
    source VARCHAR(255) DEFAULT 'FarmGen Official Reference Rate',
    status VARCHAR(20) DEFAULT 'ACTIVE',
    publication_date VARCHAR(50) NOT NULL,
    notes TEXT,
    created_by VARCHAR(64) DEFAULT 'admin',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Buyers Table
CREATE TABLE IF NOT EXISTS public.buyers (
    buyer_id VARCHAR(64) PRIMARY KEY,
    buyer_name VARCHAR(255) NOT NULL,
    company_name VARCHAR(255),
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    location VARCHAR(255),
    district VARCHAR(100),
    state VARCHAR(100) DEFAULT 'Tamil Nadu',
    password_hash VARCHAR(255),
    password_salt VARCHAR(64),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Buyer Demand Listings Table
CREATE TABLE IF NOT EXISTS public.buyer_listings (
    listing_id VARCHAR(64) PRIMARY KEY,
    buyer_id VARCHAR(64) NOT NULL,
    buyer_name VARCHAR(255) NOT NULL,
    crop VARCHAR(100) NOT NULL,
    variety VARCHAR(100),
    quantity DOUBLE PRECISION NOT NULL,
    quantity_unit VARCHAR(50) DEFAULT 'quintal',
    offered_price DOUBLE PRECISION NOT NULL,
    price_unit VARCHAR(50) DEFAULT 'INR/quintal',
    quality_grade VARCHAR(100) DEFAULT 'FAQ',
    delivery_location VARCHAR(255) NOT NULL,
    district VARCHAR(100),
    contact_method VARCHAR(50) DEFAULT 'Phone',
    contact_phone VARCHAR(50),
    contact_email VARCHAR(255),
    status VARCHAR(20) DEFAULT 'ACTIVE',
    notes TEXT,
    expiry_date VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Buyer Orders Table
CREATE TABLE IF NOT EXISTS public.buyer_orders (
    order_id VARCHAR(64) PRIMARY KEY,
    buyer_id VARCHAR(64) NOT NULL,
    buyer_name VARCHAR(255) NOT NULL,
    company_name VARCHAR(255),
    farmer_id VARCHAR(64),
    farmer_name VARCHAR(255),
    farm_name VARCHAR(255),
    crop VARCHAR(100) NOT NULL,
    variety VARCHAR(100),
    quantity DOUBLE PRECISION NOT NULL,
    quantity_unit VARCHAR(50) DEFAULT 'quintal',
    unit_price DOUBLE PRECISION NOT NULL,
    total_price DOUBLE PRECISION NOT NULL,
    delivery_location VARCHAR(255),
    district VARCHAR(100),
    pickup_date VARCHAR(50),
    status VARCHAR(50) DEFAULT 'OFFER_SENT',
    payment_terms VARCHAR(100) DEFAULT 'Bank Transfer on Inspection',
    quality_grade VARCHAR(100) DEFAULT 'Grade A',
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. Enable Row Level Security (RLS) on all public tables
-- ------------------------------------------------------------------------------
ALTER TABLE public.farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_market_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_orders ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 3. DROP ALL PERMISSIVE VULNERABLE POLICIES
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow all for farmers" ON public.farmers;
DROP POLICY IF EXISTS "Allow all for farms" ON public.farms;
DROP POLICY IF EXISTS "Allow all for app_state" ON public.app_state;
DROP POLICY IF EXISTS "Allow all for admin_sessions" ON public.admin_sessions;
DROP POLICY IF EXISTS "Allow all for user_sessions" ON public.user_sessions;
DROP POLICY IF EXISTS "Allow all for admin_market_rates" ON public.admin_market_rates;
DROP POLICY IF EXISTS "Allow all for buyers" ON public.buyers;
DROP POLICY IF EXISTS "Allow all for buyer_listings" ON public.buyer_listings;
DROP POLICY IF EXISTS "Allow all for buyer_orders" ON public.buyer_orders;

-- ------------------------------------------------------------------------------
-- 4. HARDENED POLICIES
-- ------------------------------------------------------------------------------

-- Session Tables: Strictly isolate tokens from anonymous inspection
-- Service role (backend) retains full access. Public anon role has zero read/write.
CREATE POLICY "Deny anonymous access to admin sessions"
    ON public.admin_sessions FOR ALL
    TO anon
    USING (false)
    WITH CHECK (false);

CREATE POLICY "Deny anonymous access to user sessions"
    ON public.user_sessions FOR ALL
    TO anon
    USING (false)
    WITH CHECK (false);

-- Farmers Table: Prevent harvesting of private farmer records and unauthorized creation
-- Public anon users can only read the verified default demo farmer ('FARM001')
CREATE POLICY "Public read verified demo farmer"
    ON public.farmers FOR SELECT
    TO anon
    USING (farmer_id = 'FARM001');

-- Block anonymous INSERT, UPDATE, DELETE on farmers table
CREATE POLICY "Deny anonymous farmer mutations"
    ON public.farmers FOR INSERT
    TO anon
    WITH CHECK (false);

CREATE POLICY "Deny anonymous farmer updates"
    ON public.farmers FOR UPDATE
    TO anon
    USING (false);

CREATE POLICY "Deny anonymous farmer deletes"
    ON public.farmers FOR DELETE
    TO anon
    USING (false);

-- Farms Table: Restrict farm boundaries and GPS coordinates
-- Public anon users can only view demo parcels (is_demo = true)
CREATE POLICY "Public read demo farms only"
    ON public.farms FOR SELECT
    TO anon
    USING (is_demo = true);

-- Block anonymous farm creation/deletion
CREATE POLICY "Deny anonymous farm mutations"
    ON public.farms FOR INSERT
    TO anon
    WITH CHECK (false);

CREATE POLICY "Deny anonymous farm updates"
    ON public.farms FOR UPDATE
    TO anon
    USING (false);

CREATE POLICY "Deny anonymous farm deletes"
    ON public.farms FOR DELETE
    TO anon
    USING (false);

-- Admin Market Rates: Public read for active market rates (farmers need transparency)
CREATE POLICY "Allow public read active market rates"
    ON public.admin_market_rates FOR SELECT
    TO anon, authenticated
    USING (status = 'ACTIVE');

-- Deny public modifications to market rates (only service_role / backend admin can write)
CREATE POLICY "Deny public mutations on market rates"
    ON public.admin_market_rates FOR INSERT
    TO anon
    WITH CHECK (false);

-- Buyer Listings: Public read for active listings (farmers browse procurement offers)
CREATE POLICY "Allow public read active buyer listings"
    ON public.buyer_listings FOR SELECT
    TO anon, authenticated
    USING (status = 'ACTIVE');

-- Deny anonymous modifications to buyer listings
CREATE POLICY "Deny public mutations on buyer listings"
    ON public.buyer_listings FOR INSERT
    TO anon
    WITH CHECK (false);

-- Buyers Table: Protect buyer contact details and passwords from scraping
CREATE POLICY "Deny anonymous read on buyers"
    ON public.buyers FOR SELECT
    TO anon
    USING (false);

CREATE POLICY "Deny anonymous write on buyers"
    ON public.buyers FOR INSERT
    TO anon
    WITH CHECK (false);

-- Buyer Orders: Private business contracts between buyer and farmer
CREATE POLICY "Deny anonymous access to buyer orders"
    ON public.buyer_orders FOR ALL
    TO anon
    USING (false)
    WITH CHECK (false);
