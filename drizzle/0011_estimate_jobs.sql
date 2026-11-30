CREATE TABLE IF NOT EXISTS estimate_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id text NOT NULL,
  created_by text,
  request_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','succeeded','failed')),
  total integer NOT NULL CHECK (total > 0 AND total <= 5000),
  processed integer NOT NULL DEFAULT 0,
  input jsonb NOT NULL,
  results jsonb NOT NULL DEFAULT '{}'::jsonb,
  pending jsonb NOT NULL DEFAULT '[]'::jsonb,
  prepared boolean NOT NULL DEFAULT false,
  completed_batch integer NOT NULL DEFAULT 0,
  attempt integer NOT NULL DEFAULT 1,
  run_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  UNIQUE (org_id, request_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS estimate_jobs_org_created_idx ON estimate_jobs(org_id,created_at DESC);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION enqueue_estimate_job(p_org text,p_user text,p_request uuid,p_name text,p_input jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid; v_total integer;
BEGIN
 IF p_org IS NULL OR p_org IN ('','org_demo') THEN RAISE EXCEPTION 'ORGANIZATION_REQUIRED' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('estimate-job:' || p_org,0));
 DELETE FROM estimate_jobs WHERE org_id=p_org AND expires_at<now();
 SELECT id INTO v_id FROM estimate_jobs WHERE org_id=p_org AND request_id=p_request;
 IF FOUND THEN RETURN v_id; END IF;
 IF (SELECT count(*) FROM estimate_jobs WHERE org_id=p_org AND status IN ('queued','processing')) >= 2
 THEN RAISE EXCEPTION 'ESTIMATE_QUEUE_FULL' USING ERRCODE='P0001'; END IF;
 v_total := jsonb_array_length(p_input->'rows');
 INSERT INTO estimate_jobs(org_id,created_by,request_id,name,total,input)
 VALUES(p_org,p_user,p_request,p_name,v_total,p_input) RETURNING id INTO v_id;
 RETURN v_id;
END; $$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION retry_estimate_job(p_id uuid,p_org text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('estimate-job:' || p_org,0));
 IF (SELECT count(*) FROM estimate_jobs WHERE org_id=p_org AND status IN ('queued','processing') AND expires_at>now()) >= 2 THEN RETURN; END IF;
 UPDATE estimate_jobs SET status='queued',error=null,run_id=null,attempt=attempt+1,updated_at=now()
 WHERE id=p_id AND org_id=p_org AND status='failed' AND expires_at>now();
END; $$;
