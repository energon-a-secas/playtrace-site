-- Games sent by their makers. Private until an admin approves one.
CREATE TABLE game_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  maker TEXT NOT NULL,
  project_url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  details_json TEXT NOT NULL CHECK(json_valid(details_json)),
  reporter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','approved','rejected')),
  game_id TEXT,
  admin_note TEXT NOT NULL DEFAULT '',
  resolved_by TEXT,
  resolved_at TEXT
);
CREATE INDEX game_submissions_queue_idx ON game_submissions(status,created_at DESC,id);
CREATE INDEX game_submissions_reporter_idx ON game_submissions(reporter_hash,created_at DESC);
CREATE UNIQUE INDEX game_submissions_open_url_idx ON game_submissions(canonical_url) WHERE status='open';
-- The duplicate check must not scan the catalogue on every submission.
CREATE INDEX games_project_url_idx ON games(project_url);
