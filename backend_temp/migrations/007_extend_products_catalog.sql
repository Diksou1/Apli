-- Migration: 007_extend_products_catalog
-- Description: Add columns to products table for catalog features

ALTER TABLE products 
ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]',
ADD COLUMN IF NOT EXISTS category TEXT,
ADD COLUMN IF NOT EXISTS variations JSONB DEFAULT '[]',
ADD COLUMN IF NOT EXISTS sizes JSONB DEFAULT '[]',
ADD COLUMN IF NOT EXISTS colors JSONB DEFAULT '[]',
ADD COLUMN IF NOT EXISTS warranty TEXT,
ADD COLUMN IF NOT EXISTS external_id TEXT UNIQUE;

-- We also want to ensure that the products table has a company_id if not already there (it should be, but let's be safe)
-- The products table already has company_id based on previous check.
