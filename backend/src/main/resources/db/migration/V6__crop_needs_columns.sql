-- Break crop.needs_json into typed columns so the catalogue is validated by the database
-- instead of being an opaque blob. Missing keys fall back to the worker's historical
-- defaults (pH 5.5–7.5, MODERATE water); temperatures stay optional.
ALTER TABLE crop
    ADD COLUMN ph_min     numeric(4,2),
    ADD COLUMN ph_max     numeric(4,2),
    ADD COLUMN water      varchar(8),
    ADD COLUMN temp_min_c numeric(4,1),
    ADD COLUMN temp_max_c numeric(4,1);

UPDATE crop SET
    ph_min     = COALESCE((needs_json->>'phMin')::numeric, 5.5),
    ph_max     = COALESCE((needs_json->>'phMax')::numeric, 7.5),
    water      = CASE WHEN needs_json->>'water' IN ('LOW','MODERATE','HIGH')
                      THEN needs_json->>'water' ELSE 'MODERATE' END,
    temp_min_c = (needs_json->>'tempMinC')::numeric,
    temp_max_c = (needs_json->>'tempMaxC')::numeric;

ALTER TABLE crop
    ALTER COLUMN ph_min SET NOT NULL,
    ALTER COLUMN ph_max SET NOT NULL,
    ALTER COLUMN water  SET NOT NULL,
    ADD CONSTRAINT crop_ph_bounds  CHECK (ph_min BETWEEN 0 AND 14 AND ph_max BETWEEN 0 AND 14),
    ADD CONSTRAINT crop_ph_order   CHECK (ph_min <= ph_max),
    ADD CONSTRAINT crop_water      CHECK (water IN ('LOW','MODERATE','HIGH')),
    ADD CONSTRAINT crop_temp_order CHECK (temp_min_c IS NULL OR temp_max_c IS NULL
                                          OR temp_min_c <= temp_max_c);

ALTER TABLE crop DROP COLUMN needs_json;
