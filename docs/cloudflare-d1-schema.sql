-- Cloudflare D1 (SQLite) schema for Keep Gary Alive Community Levels.
-- Apply with: wrangler d1 execute <DB_NAME> --file=docs/cloudflare-d1-schema.sql

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  short_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  author_id TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL,
  theme TEXT NOT NULL,
  loadout_json TEXT NOT NULL,
  locked_loadout INTEGER NOT NULL DEFAULT 0,
  length_px INTEGER NOT NULL,
  item_count INTEGER NOT NULL,
  allow_remix INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  plays INTEGER NOT NULL DEFAULT 1,
  clears INTEGER NOT NULL DEFAULT 1,
  likes INTEGER NOT NULL DEFAULT 0,
  creator_clear_ms INTEGER NOT NULL,
  physics_version INTEGER NOT NULL DEFAULT 1,
  codec_version INTEGER NOT NULL DEFAULT 2,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_courses_featured ON courses (hidden, featured, likes DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_top ON courses (hidden, likes DESC, plays DESC);
CREATE INDEX IF NOT EXISTS idx_courses_recent ON courses (hidden, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_author ON courses (hidden, author_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_theme ON courses (hidden, theme, likes DESC);
CREATE INDEX IF NOT EXISTS idx_courses_short_code ON courses (short_code);

CREATE TABLE IF NOT EXISTS course_likes (
  course_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (course_id, actor_id),
  FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS course_clears (
  course_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  best_time_ms INTEGER NOT NULL,
  deaths INTEGER NOT NULL DEFAULT 0,
  loadout_json TEXT NOT NULL,
  achieved_at INTEGER NOT NULL,
  PRIMARY KEY (course_id, actor_id),
  FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_clears_leaderboard ON course_clears (course_id, best_time_ms ASC);

CREATE TABLE IF NOT EXISTS course_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (course_id, actor_id),
  FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reports_course ON course_reports (course_id);

-- Official Sunset Sprint leaderboards: one PB row per (mountain, course revision, actor).
CREATE TABLE IF NOT EXISTS sprint_records (
  level_id TEXT NOT NULL,
  course_revision INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  best_time_ms INTEGER NOT NULL,
  loadout_json TEXT NOT NULL,
  medal TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  replay_json TEXT,
  achieved_at INTEGER NOT NULL,
  PRIMARY KEY (level_id, course_revision, actor_id)
);

CREATE INDEX IF NOT EXISTS idx_sprint_records_leaderboard
  ON sprint_records (level_id, course_revision, best_time_ms ASC);
