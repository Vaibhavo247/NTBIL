import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'msme.db');
export const UPLOAD_ROOT = UPLOADS_DIR;

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS otp_sessions (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    target TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    mobile TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    current_step TEXT NOT NULL DEFAULT 'kyc',
    data_json TEXT NOT NULL,
    utr_ref TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_applications_mobile ON applications(mobile);

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_url TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    gps_lat REAL,
    gps_lng REAL,
    gps_accuracy REAL,
    captured_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id TEXT NOT NULL,
    event TEXT NOT NULL,
    details_json TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS protean_transactions (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    role TEXT NOT NULL,
    signer_name TEXT NOT NULL,
    aadhaar_masked TEXT NOT NULL,
    esp_txn_id TEXT NOT NULL,
    otp_session_id TEXT NOT NULL,
    auth_method TEXT NOT NULL,
    doc_hash TEXT NOT NULL,
    gateway_mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OTP_SENT',
    uidai_auth_code TEXT,
    certificate_serial TEXT,
    created_at TEXT NOT NULL,
    signed_at TEXT
  );
`);

export function logAudit(applicationId: string, event: string, details?: unknown): void {
  const stmt = db.prepare(
    'INSERT INTO audit_logs (application_id, event, details_json, created_at) VALUES (?, ?, ?, ?)'
  );
  stmt.run(
    applicationId,
    event,
    details ? JSON.stringify(details) : null,
    new Date().toISOString()
  );
}
