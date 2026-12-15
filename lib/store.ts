import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const directory = process.env.DATA_DIR || "./data";
mkdirSync(directory, { recursive: true });

export const db = new Database(join(directory, "app.sqlite"), { create: true, strict: true });
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS pois (
    id TEXT PRIMARY KEY,
    lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
    lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    address TEXT NOT NULL,
    author TEXT NOT NULL
  ) STRICT;
`);

// SQLite fills existing rows with the default when adding the column.
if (!db.query("SELECT 1 FROM pragma_table_info('pois') WHERE name = 'category'").get()) {
  db.exec("ALTER TABLE pois ADD COLUMN category TEXT NOT NULL DEFAULT 'Sonstiges'");
}

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS tours (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mode TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS tour_stops (
    tour TEXT NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
    poi TEXT NOT NULL REFERENCES pois(id) ON DELETE CASCADE,
    ordinal INTEGER NOT NULL,
    PRIMARY KEY (tour, ordinal)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS stops_by_poi ON tour_stops(poi);
`);
