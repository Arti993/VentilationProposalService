CREATE TABLE IF NOT EXISTS automation_heartbeats (
 source text PRIMARY KEY CHECK(source IN ('notifications','reminders')),
 monitored_since timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz
);
--> statement-breakpoint
INSERT INTO automation_heartbeats(source) VALUES ('notifications'),('reminders') ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS automation_monitor_state (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), notified_status text NOT NULL DEFAULT 'healthy' CHECK(notified_status IN ('healthy','down')),
 lease_token uuid, lease_until timestamptz, pending_status text CHECK(pending_status IN ('healthy','down'))
);
--> statement-breakpoint
INSERT INTO automation_monitor_state(id) VALUES (true) ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION claim_automation_alert(p_token uuid)
RETURNS TABLE(status text, missing text[]) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_missing text[]; v_status text;
BEGIN
 IF p_token IS NULL THEN RAISE EXCEPTION 'MONITOR_TOKEN_REQUIRED'; END IF;
 PERFORM 1 FROM public.automation_monitor_state WHERE id=true FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'MONITOR_STATE_MISSING'; END IF;
 SELECT array_agg(expected.source ORDER BY expected.source) INTO v_missing FROM (VALUES ('notifications'),('reminders')) AS expected(source)
 LEFT JOIN public.automation_heartbeats h ON h.source=expected.source
 WHERE h.source IS NULL OR COALESCE(h.last_seen_at,h.monitored_since) < now() - CASE expected.source WHEN 'notifications' THEN interval '45 minutes' ELSE interval '90 minutes' END;
 v_status := CASE WHEN v_missing IS NULL THEN 'healthy' ELSE 'down' END;
 UPDATE public.automation_monitor_state SET lease_token=p_token,lease_until=now()+interval '5 minutes',pending_status=v_status
 WHERE id=true AND notified_status<>v_status AND (lease_until IS NULL OR lease_until<now());
 IF FOUND THEN RETURN QUERY SELECT v_status,COALESCE(v_missing,ARRAY[]::text[]); END IF;
END; $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION ack_automation_alert(p_token uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.automation_monitor_state SET notified_status=pending_status,lease_token=null,lease_until=null,pending_status=null
 WHERE id=true AND lease_token=p_token;
 RETURN FOUND;
END; $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION release_automation_alert(p_token uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 UPDATE public.automation_monitor_state SET lease_token=null,lease_until=null,pending_status=null WHERE id=true AND lease_token=p_token;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION claim_automation_alert(uuid),ack_automation_alert(uuid),release_automation_alert(uuid) FROM PUBLIC;
