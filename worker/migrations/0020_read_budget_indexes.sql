-- Indexes for statements that walked the whole catalogue to return a few rows.
-- Every statement still runs correctly without them; they only cut rows read.
CREATE INDEX IF NOT EXISTS editorial_game_kind_updated ON editorial_jobs(game_id,kind,updated_at);
CREATE INDEX IF NOT EXISTS source_posts_media_due ON source_posts(created_at) WHERE status='published' AND media_checked_at IS NULL;
CREATE INDEX IF NOT EXISTS feedback_activity_idx ON feedback(status,updated_at,game_id);
CREATE INDEX IF NOT EXISTS play_expectations_first_idx ON play_expectations(first_at,game_id);
CREATE INDEX IF NOT EXISTS games_author_status ON games(author_key,status);
