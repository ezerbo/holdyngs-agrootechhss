-- HOLDYNGS AGROOTECHHSS — initial schema (PostgreSQL 16 + PostGIS)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- 1. app_user ("user" is reserved in SQL, so table is app_user)
CREATE TABLE app_user (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name              varchar(120) NOT NULL,
    email             varchar(180) NOT NULL UNIQUE,
    phone             varchar(20)  NOT NULL,
    password_hash     varchar(100) NOT NULL,
    auth_provider     varchar(20)  NOT NULL DEFAULT 'LOCAL' CHECK (auth_provider IN ('LOCAL')),
    email_verified_at timestamptz,
    role              varchar(10)  NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER','ADMIN')),
    preferred_locale  varchar(2)   NOT NULL DEFAULT 'fr' CHECK (preferred_locale IN ('fr','en')),
    created_at        timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_role ON app_user(role);

-- 2. farm
CREATE TABLE farm (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    name       varchar(120) NOT NULL,
    geometry   geometry(Polygon, 4326) NOT NULL,
    area_ha    numeric(10,2) NOT NULL,
    source     varchar(12) NOT NULL CHECK (source IN ('MAP','GPS_WALK')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_farm_user ON farm(user_id);
CREATE INDEX idx_farm_geom ON farm USING GIST(geometry);

-- 3. analysis
CREATE TABLE analysis (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id            uuid NOT NULL REFERENCES farm(id) ON DELETE CASCADE,
    user_id            uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    desired_crops_json jsonb NOT NULL DEFAULT '[]',
    status             varchar(20) NOT NULL DEFAULT 'AWAITING_PAYMENT'
                       CHECK (status IN ('AWAITING_PAYMENT','QUEUED','RUNNING','DONE','FAILED')),
    requested_at       timestamptz NOT NULL DEFAULT now(),
    completed_at       timestamptz,
    error_message      text
);
CREATE INDEX idx_analysis_user ON analysis(user_id);
CREATE INDEX idx_analysis_status ON analysis(status);
CREATE INDEX idx_analysis_requested ON analysis(requested_at);

-- 4. analysis_job (worker queue)
CREATE TABLE analysis_job (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id  uuid NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
    status       varchar(12) NOT NULL DEFAULT 'QUEUED'
                 CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')),
    lease_until  timestamptz,
    attempts     int NOT NULL DEFAULT 0,
    payload_json jsonb NOT NULL
);
CREATE INDEX idx_job_status ON analysis_job(status);
CREATE INDEX idx_job_lease ON analysis_job(lease_until);

-- 5. payment (Orange Money)
CREATE TABLE payment (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id    uuid NOT NULL UNIQUE REFERENCES analysis(id) ON DELETE CASCADE,
    user_id        uuid NOT NULL REFERENCES app_user(id),
    amount_fcfa    int  NOT NULL,
    provider       varchar(15) NOT NULL DEFAULT 'ORANGE_MONEY' CHECK (provider IN ('ORANGE_MONEY')),
    orange_txn_ref varchar(80) UNIQUE,
    status         varchar(10) NOT NULL DEFAULT 'PENDING'
                   CHECK (status IN ('PENDING','PAID','FAILED','REFUNDED')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    paid_at        timestamptz
);
CREATE INDEX idx_payment_status ON payment(status);

-- 6. soil_result
CREATE TABLE soil_result (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id     uuid NOT NULL UNIQUE REFERENCES analysis(id) ON DELETE CASCADE,
    zones_geojson   jsonb NOT NULL,
    properties_json jsonb NOT NULL,
    model_r2        numeric(4,3),
    model_rmse      numeric(8,3)
);

-- 7. threshold (admin-editable config)
CREATE TABLE threshold (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    element        varchar(12) NOT NULL UNIQUE
                   CHECK (element IN ('PH','CARBON','N','P','K','SALINITY','MOISTURE')),
    unit           varchar(10) NOT NULL,
    low_max        numeric(10,3) NOT NULL,
    acceptable_max numeric(10,3) NOT NULL,
    direction      varchar(8) NOT NULL DEFAULT 'HIGHER'
                   CHECK (direction IN ('HIGHER','LOWER','RANGE')),
    optimal_min    numeric(10,3),
    optimal_max    numeric(10,3)
);

-- 8. crop (admin-editable catalogue)
CREATE TABLE crop (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name      varchar(80) NOT NULL UNIQUE,
    category  varchar(14) NOT NULL
              CHECK (category IN ('CEREAL','LEGUME','MARKET_GARDEN','FRUIT')),
    needs_json jsonb NOT NULL
);
CREATE INDEX idx_crop_category ON crop(category);

-- 9. crop_reco
CREATE TABLE crop_reco (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id       uuid NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
    crop_id           uuid NOT NULL REFERENCES crop(id),
    suitability_score numeric(4,3) NOT NULL,
    verdict           varchar(24) NOT NULL
                      CHECK (verdict IN ('RECOMMENDED','POSSIBLE_WITH_AMENDMENTS','NOT_ADVISED')),
    rationale         text,
    rank              int NOT NULL,
    is_desired        boolean NOT NULL DEFAULT false,
    UNIQUE (analysis_id, crop_id)
);
CREATE INDEX idx_reco_analysis ON crop_reco(analysis_id);
CREATE INDEX idx_reco_desired ON crop_reco(analysis_id, is_desired);

-- 10. report
CREATE TABLE report (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id  uuid NOT NULL UNIQUE REFERENCES analysis(id) ON DELETE CASCADE,
    pdf_url      varchar(500) NOT NULL,
    generated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. analysis_price (immutable price-change log)
CREATE TABLE analysis_price (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    amount_fcfa     int NOT NULL,
    currency        varchar(3) NOT NULL DEFAULT 'XOF',
    set_by_user_id  uuid NOT NULL REFERENCES app_user(id),
    note            varchar(200),
    effective_from  timestamptz NOT NULL DEFAULT now(),
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_price_effective ON analysis_price(effective_from DESC);
