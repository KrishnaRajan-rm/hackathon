/**
 * database.js — SQLite Database Initialization for PowerPath AI
 *
 * Creates all tables required by the platform:
 *   users, regions, subsidy_schemes, installations, applications,
 *   policies, grid_readings, vendors
 *
 * Uses better-sqlite3 (synchronous API) for simplicity in a prototype.
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

/**
 * Determine DB path:
 * - Local development: uses ./powerpath.db (persistent)
 * - Vercel serverless: uses /tmp/powerpath.db (ephemeral, re-seeded on cold start)
 */
function getDbPath() {
    if (process.env.VERCEL) {
        const tmpPath = '/tmp/powerpath.db';
        // On Vercel, if the DB doesn't exist in /tmp yet (cold start),
        // we let initializeDatabase + seed create it fresh
        return tmpPath;
    }
    return path.resolve(__dirname, process.env.DB_PATH || './powerpath.db');
}

const DB_PATH = getDbPath();

let db;

/**
 * Get (or create) the singleton database connection
 */
function getDb() {
    if (!db) {
        db = new Database(DB_PATH);
        // Enable WAL mode for better concurrent-read performance
        db.pragma('journal_mode = WAL');
        db.pragma('foreign_keys = ON');
    }
    return db;
}

/**
 * Create every table if it does not already exist.
 * Called once at server startup.
 */
function initializeDatabase() {
    const db = getDb();

    db.exec(`
    -- ============================================================
    -- USERS — citizens, farmers, government admins
    -- ============================================================
    CREATE TABLE IF NOT EXISTS users (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      role            TEXT NOT NULL CHECK(role IN ('admin','citizen','farmer')),
      state           TEXT,
      district        TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ============================================================
    -- REGIONS — geographic areas tracked for grid & renewable readiness
    -- ============================================================
    CREATE TABLE IF NOT EXISTS regions (
      id                      TEXT PRIMARY KEY,
      name                    TEXT NOT NULL,
      state                   TEXT NOT NULL,
      region_type             TEXT NOT NULL CHECK(region_type IN ('urban','semi-urban','rural')),
      grid_capacity_kw        REAL NOT NULL DEFAULT 0,
      current_load_kw         REAL NOT NULL DEFAULT 0,
      renewable_installations INTEGER NOT NULL DEFAULT 0,
      readiness_score         INTEGER NOT NULL DEFAULT 0 CHECK(readiness_score BETWEEN 0 AND 100),
      priority_level          TEXT NOT NULL DEFAULT 'low' CHECK(priority_level IN ('low','medium','high','critical')),
      is_priority_flagged     INTEGER NOT NULL DEFAULT 0 CHECK(is_priority_flagged IN (0,1))
    );

    -- ============================================================
    -- SUBSIDY_SCHEMES — government subsidy/incentive programs
    -- ============================================================
    CREATE TABLE IF NOT EXISTS subsidy_schemes (
      id                    TEXT PRIMARY KEY,
      name                  TEXT NOT NULL,
      target_group          TEXT NOT NULL CHECK(target_group IN ('citizen','farmer','commercial','all')),
      budget_allocated      REAL NOT NULL DEFAULT 0,
      budget_used           REAL NOT NULL DEFAULT 0,
      applications_pending  INTEGER NOT NULL DEFAULT 0,
      applications_approved INTEGER NOT NULL DEFAULT 0,
      approval_rate         REAL NOT NULL DEFAULT 0,
      deadline              TEXT,
      state_specific        TEXT NOT NULL DEFAULT 'all',
      description           TEXT,
      eligibility_criteria  TEXT,
      benefit_percentage    INTEGER NOT NULL DEFAULT 0,
      max_benefit_amount    REAL NOT NULL DEFAULT 0,
      status                TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired','draft'))
    );

    -- ============================================================
    -- INSTALLATIONS — individual renewable energy installations
    -- ============================================================
    CREATE TABLE IF NOT EXISTS installations (
      id                TEXT PRIMARY KEY,
      applicant_name    TEXT NOT NULL,
      user_id           TEXT,
      region_id         TEXT,
      system_type       TEXT NOT NULL CHECK(system_type IN ('solar','wind','biogas','hybrid')),
      capacity_kw       REAL NOT NULL DEFAULT 0,
      subsidy_scheme_id TEXT,
      subsidy_amount    REAL NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','in_progress','completed')),
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id)           REFERENCES users(id),
      FOREIGN KEY (region_id)         REFERENCES regions(id),
      FOREIGN KEY (subsidy_scheme_id) REFERENCES subsidy_schemes(id)
    );

    -- ============================================================
    -- APPLICATIONS — citizen/farmer subsidy applications
    -- ============================================================
    CREATE TABLE IF NOT EXISTS applications (
      id                TEXT PRIMARY KEY,
      user_id           TEXT,
      subsidy_scheme_id TEXT,
      state             TEXT,
      property_type     TEXT,
      income_group      TEXT,
      system_type       TEXT,
      capacity_kw       REAL NOT NULL DEFAULT 0,
      estimated_cost    REAL NOT NULL DEFAULT 0,
      subsidy_eligible  REAL NOT NULL DEFAULT 0,
      net_cost          REAL NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','approved','rejected','installation_scheduled')),
      submitted_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
      notes             TEXT,
      FOREIGN KEY (user_id)           REFERENCES users(id),
      FOREIGN KEY (subsidy_scheme_id) REFERENCES subsidy_schemes(id)
    );

    -- ============================================================
    -- POLICIES — government policies linked to subsidy schemes
    -- ============================================================
    CREATE TABLE IF NOT EXISTS policies (
      id                TEXT PRIMARY KEY,
      title             TEXT NOT NULL,
      description       TEXT,
      eligibility       TEXT,
      linked_scheme_id  TEXT,
      compliance_rate   REAL NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('active','draft','expired')),
      effective_date    TEXT,
      expiry_date       TEXT,
      FOREIGN KEY (linked_scheme_id) REFERENCES subsidy_schemes(id)
    );

    -- ============================================================
    -- GRID_READINGS — hourly load / capacity snapshots per region
    -- ============================================================
    CREATE TABLE IF NOT EXISTS grid_readings (
      id          TEXT PRIMARY KEY,
      region_id   TEXT NOT NULL,
      hour        INTEGER NOT NULL CHECK(hour BETWEEN 0 AND 23),
      load_kw     REAL NOT NULL DEFAULT 0,
      capacity_kw REAL NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (region_id) REFERENCES regions(id)
    );

    -- ============================================================
    -- VENDORS — empaneled solar/renewable vendors & service providers
    -- ============================================================
    CREATE TABLE IF NOT EXISTS vendors (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      state       TEXT NOT NULL,
      district    TEXT,
      services    TEXT,
      contact     TEXT,
      distance_km REAL NOT NULL DEFAULT 0,
      empaneled   INTEGER NOT NULL DEFAULT 1 CHECK(empaneled IN (0,1))
    );
  `);

    console.log('[DB] All tables created / verified.');
}

/**
 * Quick helper — returns true when the DB has zero users (i.e. needs seeding)
 */
function isDatabaseEmpty() {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
    return row.cnt === 0;
}

module.exports = { getDb, initializeDatabase, isDatabaseEmpty };