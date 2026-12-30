-- Standalone NTBIL Database Schema for Microsoft SQL Server
-- Run this against your separate database (e.g. NTBIL_UAT) inside the same UAT SQL Server instance.
-- Completely isolated from MSME tables and stored procedures.

-- Optional: uncomment if your DBA allows creating the database from script
-- IF DB_ID('NTBIL_UAT') IS NULL CREATE DATABASE [NTBIL_UAT];
-- GO
-- USE [NTBIL_UAT];
-- GO

IF OBJECT_ID('dbo.otp_sessions', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.otp_sessions (
    id NVARCHAR(128) NOT NULL PRIMARY KEY,
    channel NVARCHAR(32) NOT NULL,
    target NVARCHAR(128) NOT NULL,
    code NVARCHAR(64) NOT NULL,
    expires_at BIGINT NOT NULL,
    verified BIT NOT NULL DEFAULT 0,
    created_at NVARCHAR(64) NOT NULL
  );
  CREATE INDEX idx_otp_sessions_target ON dbo.otp_sessions(target);
END;

IF OBJECT_ID('dbo.applications', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.applications (
    id NVARCHAR(64) NOT NULL PRIMARY KEY,
    mobile NVARCHAR(20) NOT NULL,
    status NVARCHAR(48) NOT NULL DEFAULT 'DRAFT',
    current_step NVARCHAR(64) NOT NULL DEFAULT 'kyc',
    data_json NVARCHAR(MAX) NOT NULL,
    utr_ref NVARCHAR(128) NULL,
    created_at NVARCHAR(64) NOT NULL,
    updated_at NVARCHAR(64) NOT NULL
  );
  CREATE INDEX idx_applications_mobile ON dbo.applications(mobile);
  CREATE INDEX idx_applications_status ON dbo.applications(status);
END;

IF OBJECT_ID('dbo.documents', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.documents (
    id NVARCHAR(128) NOT NULL PRIMARY KEY,
    application_id NVARCHAR(64) NOT NULL,
    slot NVARCHAR(64) NOT NULL,
    file_name NVARCHAR(255) NOT NULL,
    mime_type NVARCHAR(128) NOT NULL,
    file_url NVARCHAR(512) NOT NULL,
    size_bytes BIGINT NOT NULL,
    gps_lat FLOAT NULL,
    gps_lng FLOAT NULL,
    gps_accuracy FLOAT NULL,
    captured_at NVARCHAR(64) NOT NULL,
    CONSTRAINT FK_documents_application
      FOREIGN KEY (application_id) REFERENCES dbo.applications(id) ON DELETE CASCADE
  );
  CREATE INDEX idx_documents_application_id ON dbo.documents(application_id);
END;

IF OBJECT_ID('dbo.audit_logs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.audit_logs (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    application_id NVARCHAR(64) NOT NULL,
    event NVARCHAR(128) NOT NULL,
    details_json NVARCHAR(MAX) NULL,
    created_at NVARCHAR(64) NOT NULL
  );
  CREATE INDEX idx_audit_logs_application_id ON dbo.audit_logs(application_id);
END;

IF OBJECT_ID('dbo.protean_transactions', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.protean_transactions (
    id NVARCHAR(128) NOT NULL PRIMARY KEY,
    application_id NVARCHAR(64) NOT NULL,
    role NVARCHAR(32) NOT NULL,
    signer_name NVARCHAR(200) NOT NULL,
    aadhaar_masked NVARCHAR(32) NOT NULL,
    esp_txn_id NVARCHAR(128) NOT NULL,
    otp_session_id NVARCHAR(128) NOT NULL,
    auth_method NVARCHAR(32) NOT NULL,
    doc_hash NVARCHAR(256) NOT NULL,
    gateway_mode NVARCHAR(32) NOT NULL,
    status NVARCHAR(32) NOT NULL DEFAULT 'OTP_SENT',
    uidai_auth_code NVARCHAR(256) NULL,
    certificate_serial NVARCHAR(128) NULL,
    created_at NVARCHAR(64) NOT NULL,
    signed_at NVARCHAR(64) NULL
  );
  CREATE INDEX idx_protean_tx_application_id ON dbo.protean_transactions(application_id);
END;
