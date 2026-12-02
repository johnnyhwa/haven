CREATE TABLE punches (
    id INTEGER PRIMARY KEY,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER,
    CHECK (end_ms IS NULL OR end_ms > start_ms)
);
CREATE INDEX punch_time ON punches(start_ms);
CREATE UNIQUE INDEX one_open_punch ON punches((1)) WHERE end_ms IS NULL;
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
PRAGMA user_version = 1;
