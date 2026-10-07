-- GENESIS domain tables (blueprint 05 section 5). Additions marked (+): dating RANGES next to the blueprint's single values, cited
-- sources, slugs, and tenant-owned tours. PostGIS is not used: occurrences keep lon/lat columns and bbox filters are plain SQL.
CREATE TABLE sources (key TEXT PRIMARY KEY, citation TEXT NOT NULL);                                   -- (+)

CREATE TABLE taxa (
  id UUID PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,                                                                             -- (+)
  scientific_name TEXT NOT NULL,
  common_name TEXT,
  rank TEXT,
  parent_id UUID REFERENCES taxa(id),
  first_appearance_mya DOUBLE PRECISION,   -- midpoint of the range below, as the blueprint's single value
  last_appearance_mya DOUBLE PRECISION,
  extinct BOOLEAN DEFAULT FALSE,
  first_min_mya DOUBLE PRECISION NOT NULL, first_max_mya DOUBLE PRECISION NOT NULL,                      -- (+)
  last_min_mya DOUBLE PRECISION, last_max_mya DOUBLE PRECISION,                                          -- (+)
  metadata JSONB,
  CHECK (first_min_mya <= first_max_mya),
  CHECK (last_min_mya IS NULL OR last_min_mya <= last_max_mya),
  CHECK (extinct = (last_min_mya IS NOT NULL))
);
CREATE INDEX taxa_parent ON taxa (parent_id);

CREATE TABLE phylogeny_edges (
  parent_taxon_id UUID REFERENCES taxa(id),
  child_taxon_id UUID REFERENCES taxa(id),
  confidence DOUBLE PRECISION,
  source_reference TEXT,
  PRIMARY KEY (parent_taxon_id, child_taxon_id)
);

CREATE TABLE fossil_occurrences (
  id UUID PRIMARY KEY,
  taxon_id UUID REFERENCES taxa(id),
  min_age_mya DOUBLE PRECISION,
  max_age_mya DOUBLE PRECISION,
  lon DOUBLE PRECISION CHECK (lon BETWEEN -180 AND 180),   -- (+) instead of GEOGRAPHY(POINT)
  lat DOUBLE PRECISION CHECK (lat BETWEEN -90 AND 90),
  formation TEXT,
  source_reference TEXT,
  CHECK (min_age_mya <= max_age_mya)
);
CREATE INDEX fossil_taxon ON fossil_occurrences (taxon_id);
CREATE INDEX fossil_age ON fossil_occurrences (min_age_mya, max_age_mya);

CREATE TABLE extinction_events (
  id UUID PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,                                                                             -- (+)
  name TEXT,
  age_mya DOUBLE PRECISION,
  duration_myr DOUBLE PRECISION,
  estimated_loss_pct DOUBLE PRECISION,
  description TEXT,
  age_min_mya DOUBLE PRECISION, age_max_mya DOUBLE PRECISION, metadata JSONB                             -- (+)
);

CREATE TABLE tours (                                                                                     -- (+) institutions' own guided tours
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES organizations(id),
  slug TEXT NOT NULL,
  script JSONB NOT NULL,
  created_by TEXT, updated_at TIMESTAMPTZ DEFAULT now(), deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (tenant_id, slug)
);
CREATE TABLE tour_shares (id BIGSERIAL PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES organizations(id), tour_id UUID REFERENCES tours(id), email TEXT, status TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE client_telemetry (id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), sample JSONB NOT NULL);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'genesis_app') THEN CREATE ROLE genesis_app LOGIN PASSWORD 'app-dev-only'; END IF;
END $$;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO genesis_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO genesis_app;
REVOKE UPDATE, DELETE ON audit_log FROM genesis_app;
REVOKE INSERT, UPDATE ON taxa, phylogeny_edges, fossil_occurrences, extinction_events, sources FROM genesis_app;   -- reference data is read-only to the API
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['tours','tour_shares','audit_log','idempotency_keys'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant'', true), '''')::uuid)', t);
  END LOOP;
END $$;
