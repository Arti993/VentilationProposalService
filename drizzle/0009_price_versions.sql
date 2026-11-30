-- Additive migration. Existing prices remain usable; their baseline is captured
-- under the organization lock before the first versioned replacement.
CREATE TABLE IF NOT EXISTS price_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id text NOT NULL,
  file_name text NOT NULL,
  item_count integer NOT NULL CHECK (item_count > 0 AND item_count <= 5000),
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  source text NOT NULL CHECK (source IN ('upload', 'restore', 'baseline')),
  restored_from uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS price_versions_org_created_idx ON price_versions (org_id, created_at DESC, id DESC);
--> statement-breakpoint
ALTER TABLE price_meta ADD COLUMN IF NOT EXISTS active_version_id uuid;

-- The function runs inside the caller's transaction. Advisory locking uses the
-- same key as the previous upload implementation, including rolling deploys.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION replace_versioned_price(
  p_org text, p_items jsonb, p_file text DEFAULT NULL,
  p_restore uuid DEFAULT NULL, p_expected uuid DEFAULT NULL
) RETURNS TABLE(inserted integer, removed integer, version_id uuid, file_name text, uploaded_at timestamptz)
LANGUAGE plpgsql AS $$
DECLARE
  v_items jsonb := p_items;
  v_file text;
  v_active uuid;
  v_new uuid := gen_random_uuid();
  v_count integer;
  v_removed integer;
  v_when timestamptz;
BEGIN
  IF p_org IS NULL OR p_org = '' THEN RAISE EXCEPTION 'PRICE_ORG_REQUIRED' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_org, 0));
  SELECT m.active_version_id, m.file_name INTO v_active, v_file FROM price_meta m WHERE m.org_id = p_org;
  IF p_restore IS NOT NULL THEN
    SELECT v.items, v.file_name INTO v_items, v_file FROM price_versions v WHERE v.org_id = p_org AND v.id = p_restore;
    IF NOT FOUND THEN RAISE EXCEPTION 'PRICE_VERSION_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
    IF v_active IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'PRICE_VERSION_CONFLICT' USING ERRCODE = 'P0001'; END IF;
    IF v_active = p_restore THEN RAISE EXCEPTION 'PRICE_VERSION_ALREADY_ACTIVE' USING ERRCODE = 'P0001'; END IF;
  ELSE
    v_file := coalesce(p_file, v_file, 'Прайс');
  END IF;
  IF v_items IS NULL OR jsonb_typeof(v_items) <> 'array' THEN RAISE EXCEPTION 'PRICE_ITEMS_INVALID' USING ERRCODE = '22023'; END IF;
  v_count := jsonb_array_length(v_items);
  IF v_count < 1 OR v_count > 5000 THEN RAISE EXCEPTION 'PRICE_ITEMS_LIMIT' USING ERRCODE = '22023'; END IF;

  -- Preserve the pre-feature price before it can be replaced. No fabricated
  -- historical uploads: this is explicitly labeled as a baseline snapshot.
  IF v_active IS NULL THEN
    INSERT INTO price_versions (org_id, file_name, item_count, items, source, created_at)
    SELECT p_org, coalesce((SELECT m.file_name FROM price_meta m WHERE m.org_id = p_org), 'Прайс до включения истории'),
      count(*)::int, jsonb_agg(jsonb_build_object('code', i.code, 'raw_name', i.raw_name,
        'price', i.price, 'type', i.type, 'dims_key', i.dims_key, 'dims', i.dims,
        'angle', i.angle, 'variant', i.variant, 'unparsed', i.unparsed) ORDER BY i.code),
      'baseline', clock_timestamp()
    FROM price_items i WHERE i.org_id = p_org HAVING count(*) > 0;
  END IF;
  v_when := clock_timestamp();
  DELETE FROM price_items i WHERE i.org_id = p_org;
  GET DIAGNOSTICS v_removed = ROW_COUNT;
  INSERT INTO price_items (org_id, code, raw_name, price, type, dims_key, dims, angle, variant, unparsed)
  SELECT p_org, x.code, x.raw_name, x.price, x.type, x.dims_key, x.dims, x.angle, x.variant, x.unparsed
  FROM jsonb_to_recordset(v_items) AS x(code text, raw_name text, price numeric(12,2), type text,
    dims_key text, dims jsonb, angle integer, variant text, unparsed text);
  -- Snapshot the normalized rows actually accepted by Postgres (including exact numeric prices).
  INSERT INTO price_versions (id, org_id, file_name, item_count, items, source, restored_from, created_at)
  SELECT v_new, p_org, v_file, v_count,
    jsonb_agg(jsonb_build_object('code', i.code, 'raw_name', i.raw_name, 'price', i.price,
      'type', i.type, 'dims_key', i.dims_key, 'dims', i.dims, 'angle', i.angle,
      'variant', i.variant, 'unparsed', i.unparsed) ORDER BY i.code),
    CASE WHEN p_restore IS NULL THEN 'upload' ELSE 'restore' END, p_restore, v_when
  FROM price_items i WHERE i.org_id = p_org;
  INSERT INTO price_meta (org_id, file_name, item_count, uploaded_at, active_version_id)
    VALUES (p_org, v_file, v_count, v_when, v_new)
    ON CONFLICT (org_id) DO UPDATE SET file_name = excluded.file_name, item_count = excluded.item_count,
      uploaded_at = excluded.uploaded_at, active_version_id = excluded.active_version_id;
  RETURN QUERY SELECT v_count, v_removed, v_new, v_file, v_when;
END;
$$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION clear_legacy_price_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.active_version_id IS NOT DISTINCT FROM OLD.active_version_id THEN NEW.active_version_id := NULL; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS price_meta_legacy_version ON price_meta;
--> statement-breakpoint
CREATE TRIGGER price_meta_legacy_version BEFORE UPDATE OF file_name, item_count, uploaded_at ON price_meta
FOR EACH ROW EXECUTE FUNCTION clear_legacy_price_version();
