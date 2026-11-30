-- Retain organization reports; anonymous/demo estimates keep their existing TTL.
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS retained boolean NOT NULL DEFAULT false;
--> statement-breakpoint
UPDATE estimates SET retained = true,
  expires_at = greatest(expires_at, now() + interval '365 days')
WHERE org_id IS NOT NULL AND org_id NOT IN ('', 'org_demo') AND NOT retained;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS estimates_history_idx ON estimates (org_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION retain_organization_estimate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.retained := NEW.org_id IS NOT NULL AND NEW.org_id NOT IN ('', 'org_demo');
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estimates_retention ON estimates;
--> statement-breakpoint
CREATE TRIGGER estimates_retention BEFORE INSERT ON estimates
FOR EACH ROW EXECUTE FUNCTION retain_organization_estimate();
