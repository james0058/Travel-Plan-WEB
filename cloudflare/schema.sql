-- Cloudflare D1 Schema for PuffyTrip (เว็บวางแผนเที่ยวพาสเทล)
-- Database: puffytrip-db (APAC)

CREATE TABLE IF NOT EXISTS app_state (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  state_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_files (
  filename TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_chunks (
  filename TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data_b64 TEXT NOT NULL,
  PRIMARY KEY (filename, chunk_index)
);

CREATE TABLE IF NOT EXISTS static_assets (
  path TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_b64 TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Relational mirror tables for direct SQL inspection & queries
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  status TEXT NOT NULL DEFAULT 'active',
  first_seen_at TEXT NOT NULL DEFAULT '',
  last_login_at TEXT NOT NULL DEFAULT '',
  login_count INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  cover_gif_url TEXT,
  invite_code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'THB',
  countries_json TEXT NOT NULL DEFAULT '["TH"]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_members (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_requests (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  message TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_invites (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  invited_email TEXT NOT NULL,
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  maps_url TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  province_id TEXT NOT NULL DEFAULT '',
  province_name TEXT NOT NULL DEFAULT '',
  district_id TEXT DEFAULT '',
  district_name TEXT DEFAULT '',
  day_number INTEGER,
  start_time TEXT,
  end_time TEXT,
  description TEXT DEFAULT '',
  icon_url TEXT DEFAULT '',
  custom_emoji TEXT DEFAULT '',
  added_by_id TEXT NOT NULL,
  voter_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_expenses (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'THB',
  paid_by TEXT NOT NULL,
  split_among_json TEXT NOT NULL DEFAULT '[]',
  split_mode TEXT NOT NULL DEFAULT 'equal',
  split_amounts_json TEXT NOT NULL DEFAULT '{}',
  settled_by_json TEXT NOT NULL DEFAULT '[]',
  prompt_pay TEXT DEFAULT '',
  bank_code TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_account_name TEXT DEFAULT '',
  qr_code_url TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS packing_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'shared',
  is_checked INTEGER NOT NULL DEFAULT 0,
  assigned_to TEXT,
  created_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_email TEXT DEFAULT '',
  platform TEXT DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_places_trip_id ON places (trip_id);
CREATE INDEX IF NOT EXISTS idx_members_trip_id ON trip_members (trip_id);
CREATE INDEX IF NOT EXISTS idx_requests_trip_id ON trip_requests (trip_id);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_id ON trip_expenses (trip_id);
CREATE INDEX IF NOT EXISTS idx_packing_trip_id ON packing_items (trip_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_push_user_id ON push_subscriptions (user_id);
