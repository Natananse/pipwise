-- Run on a test branch first. The migration owner needs REFERENCES (id)
-- on neon_auth."user" for this statement. No service role needs that grant.
CREATE TABLE pipwise_app.progress_backups (
  user_id uuid PRIMARY KEY REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL CHECK (
    jsonb_typeof(payload) = 'object' AND payload @> '{"version":1}'::jsonb
    AND octet_length(payload::text) <= 1800000
  )
);
ALTER TABLE pipwise_app.progress_backups ENABLE ROW LEVEL SECURITY;
-- The migrator's schema defaults grant app_runtime table-wide writes.
-- Clear those grants before limiting writes to the columns used by the API.
REVOKE ALL ON TABLE pipwise_app.progress_backups FROM PUBLIC, app_runtime;
GRANT SELECT, INSERT (user_id, payload), UPDATE (payload, revision, updated_at), DELETE
  ON TABLE pipwise_app.progress_backups TO app_runtime;
-- The authenticated server sets this value transaction-locally. A new
-- transaction, including on a pooled connection, starts with no visible rows.
CREATE POLICY progress_owner ON pipwise_app.progress_backups FOR ALL TO app_runtime
  USING (user_id = nullif(current_setting('pipwise.learner', true), '')::uuid)
  WITH CHECK (user_id = nullif(current_setting('pipwise.learner', true), '')::uuid);
