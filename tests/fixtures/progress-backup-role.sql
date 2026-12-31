-- Empty disposable PostgreSQL database only. Asserts account isolation, revision checks and cascade, then rolls back.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE app_runtime NOLOGIN;
CREATE ROLE migrator NOLOGIN;
CREATE SCHEMA neon_auth;
CREATE SCHEMA pipwise_app AUTHORIZATION migrator;
GRANT USAGE ON SCHEMA pipwise_app TO app_runtime;
CREATE TABLE neon_auth."user"(id uuid PRIMARY KEY);
INSERT INTO neon_auth."user" VALUES ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
GRANT USAGE ON SCHEMA neon_auth TO migrator;
GRANT REFERENCES (id) ON TABLE neon_auth."user" TO migrator;
SET LOCAL ROLE migrator;
-- Mirror the defaults installed by 02-app-permissions-and-helpers.sql.
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA pipwise_app
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
\ir ../../neon/migrations/005_progress_backups.sql
RESET ROLE;
REVOKE REFERENCES (id) ON TABLE neon_auth."user" FROM migrator;
SET LOCAL ROLE app_runtime;
DO $check$ BEGIN
 IF has_column_privilege('pipwise_app.progress_backups','user_id','UPDATE')
    OR has_column_privilege('pipwise_app.progress_backups','revision','INSERT')
    OR has_column_privilege('pipwise_app.progress_backups','updated_at','INSERT')
 THEN RAISE EXCEPTION 'runtime can change backup ownership or override creation metadata'; END IF;
END $check$;
SELECT set_config('pipwise.learner','11111111-1111-4111-8111-111111111111',true);
INSERT INTO pipwise_app.progress_backups (user_id, payload) VALUES ('11111111-1111-4111-8111-111111111111','{"version":1}') ON CONFLICT(user_id) DO NOTHING RETURNING revision,updated_at;
DO $check$ DECLARE r uuid; BEGIN
 SELECT revision INTO r FROM pipwise_app.progress_backups;
 IF r IS NULL THEN RAISE EXCEPTION 'missing'; END IF;
 UPDATE pipwise_app.progress_backups SET payload = '{"version":1,"changed":true}', revision = gen_random_uuid(), updated_at=now() WHERE revision=r AND user_id='11111111-1111-4111-8111-111111111111';
 IF NOT FOUND THEN RAISE EXCEPTION 'no update'; END IF;
 DELETE FROM pipwise_app.progress_backups WHERE revision=r;
 IF FOUND THEN RAISE EXCEPTION 'stale deletion'; END IF;
 PERFORM set_config('pipwise.learner','',true);
 IF EXISTS(SELECT user_id FROM pipwise_app.progress_backups) THEN RAISE EXCEPTION 'unscoped access'; END IF;
 PERFORM set_config('pipwise.learner','22222222-2222-4222-8222-222222222222',true);
 IF EXISTS(SELECT user_id FROM pipwise_app.progress_backups) THEN RAISE EXCEPTION 'cross account access'; END IF;
 DELETE FROM pipwise_app.progress_backups;
 IF FOUND THEN RAISE EXCEPTION 'another user deleted'; END IF;
 BEGIN
   INSERT INTO pipwise_app.progress_backups(user_id,payload) VALUES ('11111111-1111-4111-8111-111111111111','{"version":1}');
   RAISE EXCEPTION 'invalid access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
RESET ROLE;
DELETE FROM neon_auth."user" WHERE id='11111111-1111-4111-8111-111111111111';
DO $check$ BEGIN IF EXISTS(SELECT * FROM pipwise_app.progress_backups) THEN RAISE EXCEPTION 'deletion left a backup'; END IF; END $check$;
ROLLBACK;
