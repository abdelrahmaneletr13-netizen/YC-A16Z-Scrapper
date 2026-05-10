import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS startups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT,
  batch TEXT,
  category TEXT,
  description TEXT,
  source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS founders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  startup_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  title TEXT,
  linkedin_url TEXT,
  FOREIGN KEY (startup_id) REFERENCES startups(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  founder_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  confidence REAL,
  source TEXT,
  FOREIGN KEY (founder_id) REFERENCES founders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sent_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  founder_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  template_used TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL,
  FOREIGN KEY (founder_id) REFERENCES founders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_founders_startup ON founders(startup_id);
CREATE INDEX IF NOT EXISTS idx_emails_founder ON emails(founder_id);
CREATE INDEX IF NOT EXISTS idx_sent_log_founder ON sent_log(founder_id);
`;

/**
 * Opens SQLite and applies schema. Default DB path: project root / startups.db
 * @param {string} [dbPath]
 */
export function openDatabase(dbPath) {
  const resolved =
    dbPath ?? path.join(__dirname, "..", "..", "startups.db");
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(resolved);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}
