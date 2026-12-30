import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { db, logAudit, UPLOAD_ROOT } from './db.js';
import { getDbEngine, initMssql, checkMssqlHealth } from './mssqlDb.js';
import { isUatMode, UatApiError } from './services/uatClient.js';
import {
  aoDecisionUat,
  buildFaceRdPidOptions,
  evaluateBreRules,
  evaluateBreUat,
  initiateProteanEsignGateway,
  isValidAadhaarOrVid,
  isValidIfsc,
  isValidPan,
  lookupIfscDetails,
  openSavingsAccountUat,
  pennyDropUat,
  processLoanUat,
  sendOtpUat,
  verifyFaceRdPidData,
  verifyFaceRdUat,
  verifyOtpUat,
  verifyPanSandbox,
  verifyPanUat,
  verifyProteanEsignGateway,
  verifyUdyamSandbox,
  verifyUdyamUat,
} from './services/providers.js';

function getUatTokens(req: express.Request) {
  const bearer = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
  const sso =
    typeof req.headers['x-authorization'] === 'string' ? req.headers['x-authorization'] : undefined;
  return { bearerToken: bearer, ssoToken: sso };
}

function sendUatError(res: express.Response, err: unknown) {
  if (err instanceof UatApiError) {
    res.status(err.status >= 400 && err.status < 600 ? err.status : 502).json({
      error: err.message,
      uatPayload: err.payload,
    });
    return;
  }
  res.status(502).json({ error: err instanceof Error ? err.message : 'UAT request failed.' });
}

const PORT = Number(process.env.PORT || 4000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(UPLOAD_ROOT));

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const appDir = path.join(UPLOAD_ROOT, req.params.id || 'common');
    fs.mkdirSync(appDir, { recursive: true });
    cb(null, appDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname) || '.bin';
    const base = path
      .basename(file.originalname, safeExt)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}_${base}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024 },
});

function generateAppId(): string {
  const num = Math.floor(10000 + Math.random() * 89999);
  return `SSFBL-NTBIL-2026-${num}`;
}

function generateOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

app.get('/api/health', async (_req, res) => {
  const dbEngine = getDbEngine();
  const dbStatus =
    dbEngine === 'mssql'
      ? await checkMssqlHealth()
      : { connected: true, database: 'sqlite' };

  res.status(dbStatus.connected ? 200 : 503).json({
    ok: dbStatus.connected,
    service: 'ntbil-self-onboarding-api',
    dbEngine,
    dbConnected: dbStatus.connected,
    dbName: dbStatus.database,
    ...(dbStatus.error ? { dbError: dbStatus.error } : {}),
    uatMode: isUatMode(),
    authMode: String(process.env.UAT_AUTH_MODE || 'mock').trim().toLowerCase(),
    time: new Date().toISOString(),
  });
});

/* ---------------- Portal Auth Endpoint ---------------- */

const PORTAL_USERS: Record<
  string,
  {
    username: string;
    password: string;
    displayName: string;
    role: 'CBO' | 'BUSINESS_HEAD' | 'RO' | 'AO' | 'BM' | 'CREDIT_UNDERWRITER' | 'AGENT';
    roleLabel: string;
  }
> = {
  cbo: {
    username: 'cbo',
    password: 'cbo@123',
    displayName: 'CBO Executive',
    role: 'CBO',
    roleLabel: 'Chief Business Officer (CBO)',
  },
  businesshead: {
    username: 'businesshead',
    password: 'bh@123',
    displayName: 'Business Head',
    role: 'BUSINESS_HEAD',
    roleLabel: 'Business Head',
  },
  bh: {
    username: 'bh',
    password: 'bh@123',
    displayName: 'Business Head',
    role: 'BUSINESS_HEAD',
    roleLabel: 'Business Head',
  },
  ro: {
    username: 'ro',
    password: 'ro@123',
    displayName: 'RO Desk Officer',
    role: 'RO',
    roleLabel: 'Relationship Officer (RO)',
  },
  ao: {
    username: 'ao',
    password: 'ao@123',
    displayName: 'AO Field Officer',
    role: 'AO',
    roleLabel: 'Assessment Officer (AO)',
  },
  bm: {
    username: 'bm',
    password: 'bm@123',
    displayName: 'Branch Manager',
    role: 'BM',
    roleLabel: 'Branch Manager (BM)',
  },
  underwriter: {
    username: 'underwriter',
    password: 'uw@123',
    displayName: 'Credit Underwriter',
    role: 'CREDIT_UNDERWRITER',
    roleLabel: 'Credit Underwriter',
  },
  agent: {
    username: 'agent',
    password: 'agent@123',
    displayName: 'Field Agent',
    role: 'AGENT',
    roleLabel: 'NTBIL Field Agent',
  },
};

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as {
    username?: string;
    password?: string;
  };
  const key = (username || '').trim().toLowerCase();
  const pwd = password || '';

  if (!key || !pwd) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const matched = PORTAL_USERS[key];
  if (!matched || matched.password !== pwd) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }

  res.json({
    ok: true,
    user: {
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
      roleLabel: matched.roleLabel,
    },
  });
});

/* ---------------- OTP Endpoints ---------------- */

app.post('/api/otp/send', async (req, res) => {
  const { channel, target } = req.body as { channel?: string; target?: string };
  if (!channel || !target || !target.trim()) {
    res.status(400).json({ error: 'Channel and target are required.' });
    return;
  }

  const cleanTarget = target.trim();
  if (channel === 'mobile' && !/^[6-9]\d{9}$/.test(cleanTarget)) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
    return;
  }
  if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if ((channel === 'aadhaar' || channel === 'protean') && !isValidAadhaarOrVid(cleanTarget)) {
    res.status(400).json({ error: 'Invalid Aadhaar (12-digit Verhoeff) or 16-digit VID.' });
    return;
  }

  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await sendOtpUat({
        channel: channel as 'mobile' | 'email' | 'aadhaar' | 'protean',
        target: cleanTarget,
        ...tokens,
      });
      const sessionId = String(
        uatRes.sessionId || uatRes.txnId || uatRes.referenceId || crypto.randomUUID()
      );
      const expiresAt = Date.now() + 5 * 60 * 1000;
      db.prepare(
        'INSERT INTO otp_sessions (id, channel, target, code, expires_at, verified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
      ).run(sessionId, channel, cleanTarget, 'UAT', expiresAt, new Date().toISOString());

      res.json({
        sessionId,
        channel,
        target: cleanTarget,
        expiresInSeconds: 300,
        uatMode: true,
      });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  const sessionId = crypto.randomUUID();
  const code = generateOtpCode();
  const expiresAt = Date.now() + 5 * 60 * 1000;

  db.prepare(
    'INSERT INTO otp_sessions (id, channel, target, code, expires_at, verified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
  ).run(sessionId, channel, cleanTarget, code, expiresAt, new Date().toISOString());

  res.json({
    sessionId,
    channel,
    target: cleanTarget,
    expiresInSeconds: 300,
    // Expose sandboxOtp in non-production environments so evaluators can verify without an SMS gateway
    ...(IS_PROD ? {} : { sandboxOtp: code }),
  });
});

app.post('/api/otp/verify', async (req, res) => {
  const { sessionId, code } = req.body as { sessionId?: string; code?: string };
  if (!sessionId || !code) {
    res.status(400).json({ error: 'Session ID and OTP code are required.' });
    return;
  }

  const row = db
    .prepare('SELECT id, channel, target, code, expires_at, verified FROM otp_sessions WHERE id = ?')
    .get(sessionId) as
    | { id: string; channel: string; target: string; code: string; expires_at: number; verified: number }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'OTP session not found. Please request a new OTP.' });
    return;
  }
  if (Date.now() > row.expires_at) {
    res.status(400).json({ error: 'OTP has expired. Please resend.' });
    return;
  }

  if (isUatMode() && row.code === 'UAT') {
    try {
      const tokens = getUatTokens(req);
      await verifyOtpUat({
        channel: row.channel,
        target: row.target,
        sessionId,
        code: code.trim(),
        ...tokens,
      });
      db.prepare('UPDATE otp_sessions SET verified = 1 WHERE id = ?').run(sessionId);
      res.json({ verified: true, sessionId, uatMode: true });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  if (row.code !== code.trim()) {
    res.status(400).json({ error: 'Incorrect OTP entered. Please try again.' });
    return;
  }

  db.prepare('UPDATE otp_sessions SET verified = 1 WHERE id = ?').run(sessionId);
  res.json({ verified: true, sessionId });
});

/* ---------------- KYC & Udyam Verification ---------------- */

app.post('/api/kyc/verify-pan', async (req, res) => {
  const { pan, role } = req.body as { pan?: string; role?: 'applicant' | 'coApplicant' };
  if (!pan) {
    res.status(400).json({ error: 'PAN number is required.' });
    return;
  }

  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await verifyPanUat({
        pan,
        role: role === 'coApplicant' ? 'coApplicant' : 'applicant',
        bearerToken: tokens.bearerToken,
      });
      res.json({
        valid: true,
        pan: pan.toUpperCase(),
        applicantName: String(uatRes.name || uatRes.applicantName || uatRes.fullName || ''),
        permanentAddress: String(uatRes.permanentAddress || uatRes.address || ''),
        dob: String(uatRes.dob || ''),
        gender: (uatRes.gender as 'Male' | 'Female' | 'Other') || 'Male',
        uatPayload: uatRes,
      });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  const result = verifyPanSandbox(pan, role === 'coApplicant' ? 'coApplicant' : 'applicant');
  if (!result.valid) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/kyc/face-rd/options', (req, res) => {
  const { aadhaarOrVid, role } = req.body as {
    aadhaarOrVid?: string;
    role?: 'applicant' | 'coApplicant';
  };
  const clean = (aadhaarOrVid || '').replace(/\s+/g, '');
  if (!isValidAadhaarOrVid(clean)) {
    res.status(400).json({ error: 'Invalid Aadhaar (12-digit Verhoeff) or 16-digit VID.' });
    return;
  }

  const txnId = `FRD-${role === 'coApplicant' ? 'CO' : 'AP'}-${Date.now().toString().slice(-8)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const options = buildFaceRdPidOptions({ txnId });
  res.json(options);
});

app.post('/api/kyc/face-rd/verify', async (req, res) => {
  const { aadhaarOrVid, txnId, pidDataXml, sandbox } = req.body as {
    aadhaarOrVid?: string;
    txnId?: string;
    pidDataXml?: string;
    sandbox?: boolean;
  };
  if (!aadhaarOrVid || !txnId) {
    res.status(400).json({ error: 'Aadhaar/VID and txnId are required for Face RD verification.' });
    return;
  }
  if (sandbox && IS_PROD) {
    res.status(400).json({ error: 'Sandbox Face RD verification is disabled in production.' });
    return;
  }

  const result = verifyFaceRdPidData({ aadhaarOrVid, txnId, pidDataXml, sandbox });
  if (!result.verified) {
    res.status(400).json({ error: result.error || 'Face RD verification failed.', ...result });
    return;
  }

  if (isUatMode() && pidDataXml) {
    try {
      const tokens = getUatTokens(req);
      await verifyFaceRdUat({
        aadhaarOrVid,
        txnId,
        pidDataXml,
        ...tokens,
      });
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  res.json(result);
});

app.post('/api/udyam/verify', async (req, res) => {
  const { udyamNumber } = req.body as { udyamNumber?: string };
  if (!udyamNumber) {
    res.status(400).json({ error: 'Udyam registration number is required.' });
    return;
  }

  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await verifyUdyamUat({
        udyamNumber,
        bearerToken: tokens.bearerToken,
      });
      res.json({
        valid: true,
        udyamNumber,
        enterpriseName: String(uatRes.enterpriseName || uatRes.nameOfEnterprise || ''),
        entityType: String(uatRes.entityType || uatRes.organisationType || 'Proprietorship'),
        uatPayload: uatRes,
      });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  const result = verifyUdyamSandbox(udyamNumber);
  if (!result.valid) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

/* ---------------- Applications CRUD & Resume ---------------- */

interface DbDocRow {
  id: string;
  slot: string;
  file_name: string;
  mime_type: string;
  file_url: string;
  size_bytes: number;
  gps_lat: number | null;
  gps_lng: number | null;
  captured_at: string;
}

function fetchApplicationDocuments(applicationId: string) {
  const rows = db
    .prepare(
      'SELECT id, slot, file_name, mime_type, file_url, size_bytes, gps_lat, gps_lng, captured_at FROM documents WHERE application_id = ?'
    )
    .all(applicationId) as DbDocRow[];
  return rows.map((d) => ({
    id: d.id,
    slot: d.slot,
    fileName: d.file_name,
    mimeType: d.mime_type,
    fileUrl: d.file_url,
    sizeBytes: d.size_bytes,
    gpsLat: d.gps_lat,
    gpsLng: d.gps_lng,
    capturedAt: d.captured_at,
  }));
}

app.get('/api/applications', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || 'ALL').trim().toUpperCase();
  const roleFilter = String(req.query.role || '').trim().toUpperCase();
  const dateRange = String(req.query.dateRange || 'all').trim().toLowerCase();
  const fromDate = String(req.query.fromDate || '').trim();
  const toDate = String(req.query.toDate || '').trim();
  const sortOrder = String(req.query.sort || 'desc').trim().toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const rows = db
    .prepare(`SELECT * FROM applications ORDER BY updated_at ${sortOrder}`)
    .all() as {
    id: string;
    mobile: string;
    status: string;
    current_step: string;
    data_json: string;
    utr_ref: string | null;
    created_at: string;
    updated_at: string;
  }[];

  const docCountRows = db
    .prepare('SELECT application_id, COUNT(*) as cnt FROM documents GROUP BY application_id')
    .all() as { application_id: string; cnt: number }[];
  const docCountMap = new Map<string, number>();
  for (const r of docCountRows) {
    docCountMap.set(r.application_id, Number(r.cnt || 0));
  }

  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;

  const parsedItems = rows.map((r) => {
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(r.data_json || '{}') as Record<string, unknown>;
    } catch {
      data = {};
    }
    const coApp = (data.coApplicant as Record<string, unknown> | undefined) || {};
    const bre = (data.breResult as Record<string, unknown> | undefined) || {};
    const aocpv = (data.aocpv as Record<string, unknown> | undefined) || {};
    const roPreAocpvSteps = new Set([
      'contact-verification',
      'applicant-kyc',
      'applicant-address',
      'co-applicant-kyc',
      'co-applicant-address',
      'bre-check',
      'upload-images',
      'more-business-images',
      'select-loan-amount',
      'review-loan-summary',
    ]);
    const submittedPastAocpv =
      r.status === 'PENDING_AOCPV' ||
      r.status === 'PENDING_BM' ||
      r.status === 'UNDER_CREDIT_REVIEW' ||
      r.status === 'DISBURSED' ||
      r.status === 'REJECTED' ||
      Boolean(aocpv.completedAt) ||
      Boolean(data.bmDecision) ||
      !roPreAocpvSteps.has(r.current_step);
    return {
      id: r.id,
      mobile: r.mobile,
      status: r.status,
      currentStep: r.current_step,
      applicantName: String(data.applicantName || '').trim(),
      coApplicantName: String(coApp.name || '').trim(),
      panNumber: String(data.panNumber || '').trim(),
      enterpriseName: String(data.enterpriseName || '').trim(),
      loanAmount: Number(data.loanAmount || 0),
      approvedLimit: Number(bre.approvedLimit || data.approvedLimit || 0),
      utrRef: r.utr_ref,
      stageNotice: (data.stageNotice as Record<string, unknown> | null | undefined) || null,
      documentsCount: docCountMap.get(r.id) || 0,
      aocpvCompleted: Boolean(aocpv.completedAt),
      submittedPastAocpv,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  const scopedItems =
    roleFilter === 'AO'
      ? parsedItems.filter((item) => item.status === 'PENDING_AOCPV' && !item.aocpvCompleted)
      : roleFilter === 'BM'
        ? parsedItems.filter(
            (item) =>
              item.status === 'PENDING_BM' ||
              (item.status === 'PRE_APPROVED' && item.submittedPastAocpv) ||
              item.status === 'UNDER_CREDIT_REVIEW' ||
              item.status === 'DISBURSED' ||
              item.status === 'REJECTED'
          )
        : roleFilter === 'RO'
          ? parsedItems.filter((item) => !item.submittedPastAocpv)
          : parsedItems;

  const countsByStatus: Record<string, number> = {
    ALL: scopedItems.length,
    DRAFT: 0,
    IN_PROGRESS: 0,
    PRE_APPROVED: 0,
    PENDING_AOCPV: 0,
    PENDING_BM: 0,
    UNDER_CREDIT_REVIEW: 0,
    DISBURSED: 0,
    REJECTED: 0,
    ACTION_NEEDED: 0,
  };

  for (const item of scopedItems) {
    if (typeof countsByStatus[item.status] === 'number') {
      countsByStatus[item.status] += 1;
    }
    if (item.stageNotice && item.status !== 'DISBURSED' && item.status !== 'REJECTED') {
      countsByStatus.ACTION_NEEDED += 1;
    }
  }

  const filtered = scopedItems.filter((item) => {
    if (q) {
      const hay = `${item.id} ${item.mobile} ${item.applicantName} ${item.coApplicantName} ${item.panNumber} ${item.enterpriseName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (statusFilter === 'ACTION_NEEDED') {
      if (!item.stageNotice || item.status === 'DISBURSED' || item.status === 'REJECTED') {
        return false;
      }
    } else if (statusFilter && statusFilter !== 'ALL') {
      if (item.status !== statusFilter) return false;
    }

    if (dateRange && dateRange !== 'all') {
      const itemDate = new Date(item.createdAt || item.updatedAt);
      if (Number.isNaN(itemDate.getTime())) return false;
      const itemDayKey = itemDate.toISOString().slice(0, 10);

      if (dateRange === 'today') {
        const todayKey = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        const localItemKey = new Date(itemDate.getTime() - itemDate.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        if (localItemKey !== todayKey) return false;
      } else if (dateRange === '7d') {
        if (startOfToday.getTime() - itemDate.getTime() > 6 * msPerDay && itemDate < startOfToday) {
          return false;
        }
      } else if (dateRange === '30d') {
        if (startOfToday.getTime() - itemDate.getTime() > 29 * msPerDay && itemDate < startOfToday) {
          return false;
        }
      } else if (dateRange === 'custom') {
        if (fromDate && itemDayKey < fromDate) return false;
        if (toDate && itemDayKey > toDate) return false;
      }
    }

    return true;
  });

  res.json({
    applications: filtered,
    total: filtered.length,
    totalAll: scopedItems.length,
    countsByStatus,
  });
});

app.get('/api/dashboard/summary', (req, res) => {
  const period = String(req.query.period || 'Jan–Jun 2026').trim();
  const branch = String(req.query.branch || 'All branches').trim();

  const rows = db.prepare('SELECT id, status, data_json, created_at, updated_at FROM applications').all() as {
    id: string;
    status: string;
    data_json: string;
    created_at: string;
    updated_at: string;
  }[];

  const docCountRow = db.prepare('SELECT COUNT(*) as cnt FROM documents').get() as { cnt: number };
  const docsTotal = Number(docCountRow?.cnt || 0);

  let draft = 0;
  let preApproved = 0;
  let underReview = 0;
  let disbursed = 0;
  let rejected = 0;
  let actionNeeded = 0;
  let liveDisbursedAmount = 0;
  let liveSanctionedAmount = 0;

  for (const r of rows) {
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(r.data_json || '{}') as Record<string, unknown>;
    } catch {
      data = {};
    }
    const amt = Number(data.loanAmount || data.approvedLimit || 0);
    if (r.status === 'DRAFT' || r.status === 'IN_PROGRESS') draft += 1;
    else if (r.status === 'PRE_APPROVED' || r.status === 'PENDING_AOCPV' || r.status === 'PENDING_BM')
      preApproved += 1;
    else if (r.status === 'UNDER_CREDIT_REVIEW') {
      underReview += 1;
      liveSanctionedAmount += amt;
    } else if (r.status === 'DISBURSED') {
      disbursed += 1;
      liveDisbursedAmount += amt;
      liveSanctionedAmount += amt;
    } else if (r.status === 'REJECTED') rejected += 1;

    if (data.stageNotice && r.status !== 'DISBURSED' && r.status !== 'REJECTED') {
      actionNeeded += 1;
    }
  }

  const branchFactorMap: Record<string, number> = {
    'All branches': 1,
    'Mumbai - Fort': 0.36,
    Pune: 0.24,
    'Navi Mumbai': 0.22,
    Surat: 0.18,
  };
  const periodFactorMap: Record<string, number> = {
    'Jan–Jun 2026': 1,
    'Last 30 Days': 0.32,
    Today: 0.08,
  };
  const scale = (branchFactorMap[branch] ?? 1) * (periodFactorMap[period] ?? 1);

  const liveCrDisbursed = liveDisbursedAmount / 10_000_000;
  const baseDisbursedCr = Math.round(87 * scale + liveCrDisbursed);
  const totalAppsDisplay = Math.round(2456 * scale) + rows.length;
  const sanctionsDisplay = Math.round(1842 * scale) + underReview + disbursed;
  const withinSlaPct = Math.min(99, Math.max(91, 96 - (actionNeeded > 2 ? 1 : 0)));

  const monthlyBaseline = [
    { month: 'Jan', sanction: 12, disbursement: 8 },
    { month: 'Feb', sanction: 15, disbursement: 11 },
    { month: 'Mar', sanction: 16, disbursement: 13 },
    { month: 'Apr', sanction: 19, disbursement: 16 },
    { month: 'May', sanction: 21, disbursement: 18 },
    { month: 'Jun', sanction: 24, disbursement: 21 },
  ].map((m, idx) => ({
    month: m.month,
    sanction: Math.max(1, Math.round(m.sanction * scale + (idx === 5 ? liveSanctionedAmount / 10_000_000 : 0))),
    disbursement: Math.max(1, Math.round(m.disbursement * scale + (idx === 5 ? liveCrDisbursed : 0))),
  }));

  const pipeline = [
    { label: 'Leads', count: Math.round(3200 * scale) + rows.length * 2, color: '#065F63' },
    { label: 'Applications', count: totalAppsDisplay, color: '#0E7490' },
    { label: 'Credit review', count: Math.round(1980 * scale) + underReview + preApproved, color: '#0D9488' },
    { label: 'Sanctioned', count: sanctionsDisplay, color: '#14B8A6' },
    { label: 'Disbursed', count: Math.round(1650 * scale) + disbursed, color: '#5EEAD4' },
  ];

  const stateDisbursement = [
    { state: 'Maharashtra', crores: Math.max(1, Math.round(28 * scale + liveCrDisbursed)), color: '#0A2E6E' },
    { state: 'Karnataka', crores: Math.max(1, Math.round(22 * scale)), color: '#0E7490' },
    { state: 'Gujarat', crores: Math.max(1, Math.round(16 * scale)), color: '#14B8A6' },
    { state: 'Other states', crores: Math.max(1, Math.round(21 * scale)), color: '#6EE7B7' },
  ];

  res.json({
    period,
    branch,
    liveStats: {
      total: rows.length,
      draft,
      preApproved,
      underReview,
      disbursed,
      rejected,
      actionNeeded,
      docsTotal,
      liveDisbursedAmount,
    },
    kpis: {
      disbursedCrores: baseDisbursedCr,
      applicationsCount: totalAppsDisplay,
      sanctionsCount: sanctionsDisplay,
      withinSlaPct,
    },
    sanctionVsDisbursement: monthlyBaseline,
    pipeline,
    sla: {
      withinPct: withinSlaPct,
      atRiskPct: 3,
      breachedPct: Math.max(1, 100 - withinSlaPct - 3),
    },
    stateDisbursement,
    actionCentre: {
      creditReviewsPending: underReview,
      documentsPending: draft + actionNeeded,
      approvalsPending: preApproved + underReview,
    },
  });
});

app.get('/api/applications/lookup', (req, res) => {
  const mobile = String(req.query.mobile || '').trim();
  const appId = String(req.query.id || '').trim();

  let row:
    | {
        id: string;
        mobile: string;
        status: string;
        current_step: string;
        data_json: string;
        utr_ref: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (appId) {
    row = db.prepare('SELECT * FROM applications WHERE id = ?').get(appId) as typeof row;
  } else if (mobile) {
    row = db
      .prepare('SELECT * FROM applications WHERE mobile = ? ORDER BY updated_at DESC LIMIT 1')
      .get(mobile) as typeof row;
  }

  if (!row) {
    res.status(404).json({ error: 'No matching application found.' });
    return;
  }

  const docs = fetchApplicationDocuments(row.id);
  res.json({
    id: row.id,
    mobile: row.mobile,
    status: row.status,
    currentStep: row.current_step,
    utrRef: row.utr_ref,
    data: JSON.parse(row.data_json),
    documents: docs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
});

app.post('/api/applications', (req, res) => {
  const { mobile, data, currentStep } = req.body as {
    mobile?: string;
    data?: Record<string, unknown>;
    currentStep?: string;
  };

  if (!mobile || !/^[6-9]\d{9}$/.test(mobile)) {
    res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    return;
  }

  const id = generateAppId();
  const now = new Date().toISOString();
  const payload = { ...(data || {}), applicationId: id };

  db.prepare(
    'INSERT INTO applications (id, mobile, status, current_step, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, mobile, 'DRAFT', currentStep || 'applicant-kyc', JSON.stringify(payload), now, now);

  logAudit(id, 'APPLICATION_CREATED', { mobile });

  res.status(201).json({
    id,
    mobile,
    status: 'DRAFT',
    currentStep: currentStep || 'applicant-kyc',
    approvedLimit: 105000,
    processingFee: 4200,
    interestRate: 20,
    data: payload,
  });
});

app.get('/api/applications/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | {
        id: string;
        mobile: string;
        status: string;
        current_step: string;
        data_json: string;
        utr_ref: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const docs = fetchApplicationDocuments(row.id);
  const logs = db
    .prepare('SELECT event, details_json, created_at FROM audit_logs WHERE application_id = ? ORDER BY id ASC')
    .all(row.id);

  res.json({
    id: row.id,
    mobile: row.mobile,
    status: row.status,
    currentStep: row.current_step,
    utrRef: row.utr_ref,
    data: JSON.parse(row.data_json),
    documents: docs,
    auditLogs: logs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
});

app.patch('/api/applications/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; data_json: string; current_step: string; status: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const { data, currentStep, status } = req.body as {
    data?: Record<string, unknown>;
    currentStep?: string;
    status?: string;
  };

  const merged = { ...JSON.parse(existing.data_json), ...(data || {}) };
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE applications SET data_json = ?, current_step = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(
    JSON.stringify(merged),
    currentStep || existing.current_step,
    status || existing.status,
    now,
    req.params.id
  );

  res.json({
    id: req.params.id,
    status: status || existing.status,
    currentStep: currentStep || existing.current_step,
    data: merged,
    updatedAt: now,
  });
});

/* ---------------- Document & Camera Photo Upload ---------------- */

app.post('/api/applications/:id/documents', upload.single('file'), (req, res) => {
  const existing = db.prepare('SELECT id FROM applications WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'File upload is required.' });
    return;
  }

  const { slot, gpsLat, gpsLng, gpsAccuracy } = req.body as {
    slot?: string;
    gpsLat?: string;
    gpsLng?: string;
    gpsAccuracy?: string;
  };

  const docId = crypto.randomUUID();
  const fileUrl = `/uploads/${req.params.id}/${req.file.filename}`;
  const capturedAt = new Date().toISOString();

  // Replace previous document in same slot
  db.prepare('DELETE FROM documents WHERE application_id = ? AND slot = ?').run(
    req.params.id,
    slot || 'unknown'
  );

  db.prepare(
    `INSERT INTO documents (id, application_id, slot, file_name, mime_type, file_url, size_bytes, gps_lat, gps_lng, gps_accuracy, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    docId,
    req.params.id,
    slot || 'unknown',
    req.file.originalname,
    req.file.mimetype,
    fileUrl,
    req.file.size,
    gpsLat ? Number(gpsLat) : null,
    gpsLng ? Number(gpsLng) : null,
    gpsAccuracy ? Number(gpsAccuracy) : null,
    capturedAt
  );

  logAudit(req.params.id, 'DOCUMENT_UPLOADED', {
    slot: slot || 'unknown',
    fileName: req.file.originalname,
    sizeBytes: req.file.size,
  });

  res.status(201).json({
    id: docId,
    slot: slot || 'unknown',
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    fileUrl,
    sizeBytes: req.file.size,
    gpsLat: gpsLat ? Number(gpsLat) : null,
    gpsLng: gpsLng ? Number(gpsLng) : null,
    capturedAt,
  });
});

/* ---------------- Bank IFSC, Penny Drop & e-NACH ---------------- */

app.get('/api/bank/ifsc/:code', async (req, res) => {
  const code = req.params.code.toUpperCase();
  if (!isValidIfsc(code)) {
    res.status(400).json({ error: 'Invalid IFSC code format (e.g., SURY0000021).' });
    return;
  }
  const details = await lookupIfscDetails(code);
  if (!details) {
    res.status(404).json({ error: 'IFSC code not found.' });
    return;
  }
  res.json(details);
});

app.post('/api/bank/penny-drop', async (req, res) => {
  const { applicationId, bankName, ifscCode, accountNumber } = req.body as {
    applicationId?: string;
    bankName?: string;
    ifscCode?: string;
    accountNumber?: string;
  };

  if (!ifscCode || !isValidIfsc(ifscCode)) {
    res.status(400).json({ error: 'Valid IFSC code is required.' });
    return;
  }
  if (!accountNumber || !/^\d{9,18}$/.test(accountNumber)) {
    res.status(400).json({ error: 'Account number must be 9 to 18 digits.' });
    return;
  }

  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await pennyDropUat({
        accountNumber,
        ifsc: ifscCode.toUpperCase(),
        bearerToken: tokens.bearerToken,
      });
      const ref = String(uatRes.pennyDropRef || uatRes.referenceId || `PD${Date.now().toString().slice(-10)}`);
      if (applicationId) {
        logAudit(applicationId, 'PENNY_DROP_VERIFIED', { bankName, ifscCode, ref, uat: true });
      }
      res.json({
        verified: true,
        pennyDropRef: ref,
        accountHolderName: String(uatRes.accountHolderName || uatRes.beneficiaryName || 'Verified Account'),
        status: String(uatRes.status || 'Penny Dropped'),
        uatPayload: uatRes,
      });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  const ref = `PD${Date.now().toString().slice(-10)}`;
  if (applicationId) {
    logAudit(applicationId, 'PENNY_DROP_VERIFIED', { bankName, ifscCode, ref });
  }

  res.json({
    verified: true,
    pennyDropRef: ref,
    accountHolderName: 'PRATIK PANDHURAND PATIL',
    status: 'Penny Dropped',
  });
});

app.post('/api/bank/open-savings-account', async (req, res) => {
  const {
    applicationId,
    productCode,
    productName,
    addNominee,
    nomineeName,
    nomineeAge,
    nomineeRelationship,
    appointeeName,
    appointeeAge,
    nomineeStreetName,
    nomineeAddressLine,
    nomineeLandmark,
    nomineePostCode,
    nomineeCity,
    nomineeState,
    debitCardRequired,
    internetBanking,
    mobileBanking,
  } = req.body as {
    applicationId?: string;
    productCode?: string;
    productName?: string;
    addNominee?: boolean;
    nomineeName?: string;
    nomineeAge?: string;
    nomineeRelationship?: string;
    appointeeName?: string;
    appointeeAge?: string;
    nomineeStreetName?: string;
    nomineeAddressLine?: string;
    nomineeLandmark?: string;
    nomineePostCode?: string;
    nomineeCity?: string;
    nomineeState?: string;
    debitCardRequired?: boolean;
    internetBanking?: boolean;
    mobileBanking?: boolean;
  };

  if (productCode !== '1010' && productCode !== '1015') {
    res.status(400).json({ error: 'Valid savings product code (1010 or 1015) is required.' });
    return;
  }

  if (addNominee) {
    if (!nomineeName?.trim()) {
      res.status(400).json({ error: 'Nominee name is required.' });
      return;
    }
    const ageNum = Number(nomineeAge);
    if (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120) {
      res.status(400).json({ error: 'Valid nominee age is required.' });
      return;
    }
    if (!nomineeRelationship?.trim()) {
      res.status(400).json({ error: 'Nominee relationship is required.' });
      return;
    }
    if (ageNum < 18) {
      const appAgeNum = Number(appointeeAge);
      if (!appointeeName?.trim() || !Number.isFinite(appAgeNum) || appAgeNum < 18) {
        res.status(400).json({ error: 'An adult appointee (18+ years) is required for minor nominees.' });
        return;
      }
    }
    if (!nomineeStreetName?.trim() || !nomineeAddressLine?.trim() || !nomineeLandmark?.trim()) {
      res.status(400).json({ error: 'Nominee street name, address line, and landmark are required.' });
      return;
    }
    if (!/^\d{6}$/.test(String(nomineePostCode || '').trim()) || !nomineeCity?.trim() || !nomineeState?.trim()) {
      res.status(400).json({ error: 'Valid 6-digit pincode, city, and state are required for nominee.' });
      return;
    }
  }

  const resolvedProductName =
    productName?.trim() ||
    (productCode === '1015' ? 'Savings Sunrise Account' : 'Special SB for Retail Asset');

  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await openSavingsAccountUat({
        payload: req.body as Record<string, unknown>,
        bearerToken: tokens.bearerToken,
      });
      const accountNumber = String(uatRes.accountNumber || uatRes.acctNo || '');
      const accountRequestRef = String(uatRes.accountRequestRef || uatRes.referenceId || `SAV${Date.now().toString().slice(-10)}`);
      const pennyDropRef = String(uatRes.pennyDropRef || `PD${Date.now().toString().slice(-10)}`);
      if (applicationId) {
        logAudit(applicationId, 'SAVINGS_ACCOUNT_OPENED', {
          productCode,
          productName: resolvedProductName,
          accountRequestRef,
          cifId: uatRes.cifId || uatRes.cifNumber || null,
          uat: true,
        });
      }
      res.status(201).json({
        created: true,
        message: String(uatRes.message || 'Savings account & CIF created via UAT.'),
        accountRequestRef,
        pennyDropRef,
        bankName: 'SURYODAY SMALL FINANCE BANK LTD',
        ifscCode: String(uatRes.ifscCode || 'SURY0000011'),
        branchName: String(uatRes.branchName || 'Suryoday Digital Retail Branch'),
        accountType: resolvedProductName,
        accountNumber,
        productCode,
        productName: resolvedProductName,
        uatPayload: uatRes,
      });
      return;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  const suffix = String(Math.floor(1000000000 + Math.random() * 8999999999));
  const accountNumber = `${productCode}${suffix}`;
  const accountRequestRef = `SAV${Date.now().toString().slice(-10)}`;
  const pennyDropRef = `PD${Date.now().toString().slice(-10)}`;

  if (applicationId) {
    logAudit(applicationId, 'SAVINGS_ACCOUNT_OPENED', {
      productCode,
      productName: resolvedProductName,
      accountRequestRef,
      addNominee: Boolean(addNominee),
      debitCardRequired: Boolean(debitCardRequired),
      internetBanking: Boolean(internetBanking),
      mobileBanking: Boolean(mobileBanking),
    });
  }

  res.status(201).json({
    created: true,
    message: 'Savings account request submitted successfully.',
    accountRequestRef,
    pennyDropRef,
    bankName: 'SURYODAY SMALL FINANCE BANK LTD',
    ifscCode: 'SURY0000011',
    branchName: 'Suryoday Digital Retail Branch',
    accountType: resolvedProductName,
    accountNumber,
    productCode,
    productName: resolvedProductName,
  });
});

app.post('/api/mandate/register', (req, res) => {
  const { applicationId, maxAmount, emiAmount } = req.body as {
    applicationId?: string;
    maxAmount?: number;
    emiAmount?: number;
  };
  const mandateId = `NACH${Date.now().toString().slice(-10)}`;
  if (applicationId) {
    logAudit(applicationId, 'ENACH_MANDATE_REGISTERED', { mandateId, maxAmount, emiAmount });
  }
  res.json({
    mandateId,
    status: 'ACTIVE',
    debitDay: '5th of every month',
    npciApproved: true,
  });
});

/* ---------------- Protean eSign (NSDL e-Gov ASP) & Final Submission ---------------- */

app.post('/api/protean/esign/initiate', async (req, res) => {
  const { applicationId, role, signerName, aadhaarOrVid, authMethod, authorized } = req.body as {
    applicationId?: string;
    role?: 'applicant' | 'coApplicant';
    signerName?: string;
    aadhaarOrVid?: string;
    authMethod?: 'otp' | 'biometric';
    authorized?: boolean;
  };

  if (!applicationId) {
    res.status(400).json({ error: 'Application ID is required.' });
    return;
  }
  if (!authorized) {
    res.status(400).json({ error: 'Protean eGov authorization consent is required.' });
    return;
  }
  const cleanAadhaar = String(aadhaarOrVid || '').replace(/\s+/g, '');
  if (!isValidAadhaarOrVid(cleanAadhaar)) {
    res.status(400).json({ error: 'Invalid Aadhaar (12-digit Verhoeff) or 16-digit VID.' });
    return;
  }

  const resolvedRole: 'applicant' | 'coApplicant' =
    role === 'coApplicant' ? 'coApplicant' : 'applicant';
  const resolvedMethod: 'otp' | 'biometric' =
    authMethod === 'biometric' ? 'biometric' : 'otp';
  const resolvedName = (signerName || resolvedRole).trim();

  const gateway = await initiateProteanEsignGateway({
    applicationId,
    role: resolvedRole,
    signerName: resolvedName,
    aadhaarOrVid: cleanAadhaar,
    authMethod: resolvedMethod,
  });

  const sessionId = crypto.randomUUID();
  const code = generateOtpCode();
  const now = new Date().toISOString();
  const expiresAt = Date.now() + 5 * 60 * 1000;

  db.prepare(
    'INSERT INTO otp_sessions (id, channel, target, code, expires_at, verified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
  ).run(sessionId, 'protean', cleanAadhaar, code, expiresAt, now);

  const txnRecordId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO protean_transactions (
      id, application_id, role, signer_name, aadhaar_masked, esp_txn_id,
      otp_session_id, auth_method, doc_hash, gateway_mode, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OTP_SENT', ?)`
  ).run(
    txnRecordId,
    applicationId,
    resolvedRole,
    resolvedName,
    gateway.aadhaarMasked,
    gateway.espTxnId,
    sessionId,
    resolvedMethod,
    gateway.docHash,
    gateway.gatewayMode,
    now
  );

  logAudit(applicationId, 'PROTEAN_ESIGN_INITIATED', {
    role: resolvedRole,
    espTxnId: gateway.espTxnId,
    aspId: gateway.aspId,
    aadhaarMasked: gateway.aadhaarMasked,
    gatewayMode: gateway.gatewayMode,
  });

  res.status(201).json({
    sessionId,
    espTxnId: gateway.espTxnId,
    aspId: gateway.aspId,
    aadhaarMasked: gateway.aadhaarMasked,
    docHash: gateway.docHash,
    gatewayMode: gateway.gatewayMode,
    expiresInSeconds: 300,
    ...(IS_PROD ? {} : { sandboxOtp: code }),
  });
});

app.post('/api/protean/esign/resend', (req, res) => {
  const { sessionId, espTxnId } = req.body as { sessionId?: string; espTxnId?: string };
  if (!sessionId && !espTxnId) {
    res.status(400).json({ error: 'Protean session ID or ESP transaction ID is required.' });
    return;
  }

  const txn = (
    espTxnId
      ? db
          .prepare('SELECT id, application_id, otp_session_id, aadhaar_masked FROM protean_transactions WHERE esp_txn_id = ? ORDER BY created_at DESC LIMIT 1')
          .get(espTxnId)
      : db
          .prepare('SELECT id, application_id, otp_session_id, aadhaar_masked FROM protean_transactions WHERE otp_session_id = ? ORDER BY created_at DESC LIMIT 1')
          .get(sessionId!)
  ) as { id: string; application_id: string; otp_session_id: string; aadhaar_masked: string } | undefined;

  if (!txn) {
    res.status(404).json({ error: 'Protean eSign transaction not found.' });
    return;
  }

  const newSessionId = crypto.randomUUID();
  const code = generateOtpCode();
  const now = new Date().toISOString();
  const expiresAt = Date.now() + 5 * 60 * 1000;

  const prevOtp = db
    .prepare('SELECT target FROM otp_sessions WHERE id = ?')
    .get(txn.otp_session_id) as { target?: string } | undefined;

  db.prepare(
    'INSERT INTO otp_sessions (id, channel, target, code, expires_at, verified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
  ).run(newSessionId, 'protean', prevOtp?.target || txn.aadhaar_masked, code, expiresAt, now);

  db.prepare('UPDATE protean_transactions SET otp_session_id = ?, status = ? WHERE id = ?').run(
    newSessionId,
    'OTP_SENT',
    txn.id
  );

  logAudit(txn.application_id, 'PROTEAN_OTP_RESENT', { espTxnId: espTxnId || '' });

  res.json({
    sessionId: newSessionId,
    expiresInSeconds: 300,
    ...(IS_PROD ? {} : { sandboxOtp: code }),
  });
});

app.post('/api/protean/esign/verify', async (req, res) => {
  const { applicationId, sessionId, espTxnId, otp, role, method, signerName } = req.body as {
    applicationId?: string;
    sessionId?: string;
    espTxnId?: string;
    otp?: string;
    role?: 'applicant' | 'coApplicant';
    method?: string;
    signerName?: string;
  };

  if (!applicationId || !sessionId || !otp) {
    res.status(400).json({ error: 'Application ID, Protean session ID, and OTP are required.' });
    return;
  }

  const existingApp = db
    .prepare('SELECT id, data_json, status FROM applications WHERE id = ?')
    .get(applicationId) as { id: string; data_json: string; status: string } | undefined;
  if (!existingApp) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const otpRow = db
    .prepare('SELECT id, code, expires_at FROM otp_sessions WHERE id = ? AND channel = ?')
    .get(sessionId, 'protean') as { id: string; code: string; expires_at: number } | undefined;
  if (!otpRow) {
    res.status(404).json({ error: 'Protean OTP session not found. Please request a new OTP.' });
    return;
  }
  if (Date.now() > otpRow.expires_at) {
    res.status(400).json({ error: 'Protean OTP has expired. Please resend.' });
    return;
  }
  if (otpRow.code !== otp.trim()) {
    res.status(400).json({ error: 'Incorrect Protean Aadhaar OTP. Please try again.' });
    return;
  }

  const txnRow = db
    .prepare(
      'SELECT id, esp_txn_id, role, auth_method, gateway_mode FROM protean_transactions WHERE otp_session_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(sessionId) as
    | { id: string; esp_txn_id: string; role: 'applicant' | 'coApplicant'; auth_method: 'otp' | 'biometric'; gateway_mode: 'live' | 'sandbox' }
    | undefined;

  const resolvedRole: 'applicant' | 'coApplicant' =
    role === 'coApplicant' || txnRow?.role === 'coApplicant' ? 'coApplicant' : 'applicant';
  const resolvedEspTxn = espTxnId || txnRow?.esp_txn_id || `PRT-ESP-${Date.now().toString().slice(-8)}`;
  const resolvedMode = txnRow?.gateway_mode || 'sandbox';
  const resolvedMethod: 'otp' | 'biometric' =
    method === 'biometric' || txnRow?.auth_method === 'biometric' ? 'biometric' : 'otp';

  const gatewayRes = await verifyProteanEsignGateway({
    espTxnId: resolvedEspTxn,
    applicationId,
    role: resolvedRole,
    otp: otp.trim(),
    authMethod: resolvedMethod,
    gatewayMode: resolvedMode,
  });

  if (!gatewayRes.verified) {
    res.status(400).json({ error: gatewayRes.error || 'Protean eSign verification failed.' });
    return;
  }

  const now = gatewayRes.signedAt || new Date().toISOString();
  db.prepare('UPDATE otp_sessions SET verified = 1 WHERE id = ?').run(sessionId);

  if (txnRow) {
    db.prepare(
      `UPDATE protean_transactions
       SET status = 'SIGNED', uidai_auth_code = ?, certificate_serial = ?, signed_at = ?
       WHERE id = ?`
    ).run(gatewayRes.uidaiAuthCode, gatewayRes.certificateSerial, now, txnRow.id);
  }

  if (resolvedRole === 'applicant') {
    const esignTxnId = `LGL-APP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare('UPDATE applications SET current_step = ?, updated_at = ? WHERE id = ?').run(
      'leegality-identity',
      now,
      applicationId
    );
    logAudit(applicationId, 'PROTEAN_APPLICANT_SIGNED', {
      esignTxnId,
      espTxnId: gatewayRes.espTxnId,
      uidaiAuthCode: gatewayRes.uidaiAuthCode,
      gatewayMode: gatewayRes.gatewayMode,
      signerName,
    });
    res.json({
      signed: false,
      roleSigned: true,
      esignTxnId,
      espTxnId: gatewayRes.espTxnId,
      uidaiAuthCode: gatewayRes.uidaiAuthCode,
      certificateSerial: gatewayRes.certificateSerial,
      gatewayMode: gatewayRes.gatewayMode,
      status: existingApp.status,
      submittedAt: now,
    });
    return;
  }

  const esignTxnId = `LGL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const parsedData = JSON.parse(existingApp.data_json || '{}') as Record<string, unknown>;
  delete parsedData.stageNotice;

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run('UNDER_CREDIT_REVIEW', 'application-review', JSON.stringify(parsedData), now, applicationId);

  logAudit(applicationId, 'PROTEAN_ESIGN_COMPLETED_AND_SUBMITTED', {
    role: 'coApplicant',
    esignTxnId,
    espTxnId: gatewayRes.espTxnId,
    uidaiAuthCode: gatewayRes.uidaiAuthCode,
    gatewayMode: gatewayRes.gatewayMode,
    signerName,
  });

  res.json({
    signed: true,
    roleSigned: true,
    esignTxnId,
    espTxnId: gatewayRes.espTxnId,
    uidaiAuthCode: gatewayRes.uidaiAuthCode,
    certificateSerial: gatewayRes.certificateSerial,
    gatewayMode: gatewayRes.gatewayMode,
    status: 'UNDER_CREDIT_REVIEW',
    submittedAt: now,
  });
});

app.get('/api/protean/esign/status/:applicationId', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, role, signer_name, aadhaar_masked, esp_txn_id, auth_method, doc_hash,
              gateway_mode, status, uidai_auth_code, certificate_serial, created_at, signed_at
       FROM protean_transactions
       WHERE application_id = ?
       ORDER BY created_at ASC`
    )
    .all(req.params.applicationId) as Array<Record<string, unknown>>;

  res.json({
    applicationId: req.params.applicationId,
    gatewayMode: process.env.PROTEAN_ESIGN_API_URL && process.env.PROTEAN_API_KEY ? 'live' : 'sandbox',
    aspId: process.env.PROTEAN_ASP_ID || 'SURYODAY_ASP_01',
    transactions: rows.map((r) => ({
      id: r.id,
      role: r.role,
      signerName: r.signer_name,
      aadhaarMasked: r.aadhaar_masked,
      espTxnId: r.esp_txn_id,
      authMethod: r.auth_method,
      docHash: r.doc_hash,
      gatewayMode: r.gateway_mode,
      status: r.status,
      uidaiAuthCode: r.uidai_auth_code,
      certificateSerial: r.certificate_serial,
      createdAt: r.created_at,
      signedAt: r.signed_at,
    })),
  });
});

/* ---------------- Legacy / Generic eSign Completion ---------------- */

app.post('/api/esign/complete', (req, res) => {
  const { applicationId, role, method, signerName } = req.body as {
    applicationId?: string;
    role?: 'applicant' | 'coApplicant';
    method?: string;
    signerName?: string;
  };

  if (!applicationId) {
    res.status(400).json({ error: 'Application ID is required.' });
    return;
  }

  const existing = db.prepare('SELECT id, data_json, status FROM applications WHERE id = ?').get(applicationId) as
    | { id: string; data_json: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const now = new Date().toISOString();

  if (role === 'applicant') {
    const esignTxnId = `LGL-APP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare('UPDATE applications SET current_step = ?, updated_at = ? WHERE id = ?').run(
      'leegality-identity',
      now,
      applicationId
    );
    logAudit(applicationId, 'APPLICANT_ESIGN_COMPLETED', { esignTxnId, method, signerName });
    res.json({
      signed: false,
      roleSigned: true,
      esignTxnId,
      status: existing.status,
      submittedAt: now,
    });
    return;
  }

  const esignTxnId = `LGL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, unknown>;
  delete parsedData.stageNotice;

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run('UNDER_CREDIT_REVIEW', 'application-review', JSON.stringify(parsedData), now, applicationId);

  logAudit(applicationId, 'ESIGN_COMPLETED_AND_SUBMITTED', {
    role: role || 'coApplicant',
    esignTxnId,
    method,
    signerName,
  });

  res.json({
    signed: true,
    roleSigned: true,
    esignTxnId,
    status: 'UNDER_CREDIT_REVIEW',
    submittedAt: now,
  });
});

/* ---------------- Underwriter / RO Ops Endpoints ---------------- */

const ROLLBACK_ALLOWED_STEPS = new Set([
  'applicant-address',
  'co-applicant-address',
  'bre-check',
  'upload-images',
  'select-loan-amount',
  'aocpv-verification',
  'post-aocpv-loan-summary',
  'bm-review',
  'personal-info',
  'bank-method',
  'open-savings-account',
  'select-bank-account',
  'account-verification',
  'enable-auto-debit',
  'leegality-identity',
]);

app.post('/api/ao/applications/:id/submit-aocpv', (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const {
    verifiedRoImages,
    remarks,
    completedBy,
    homeGpsLat,
    homeGpsLng,
    homeGpsAccuracy,
    finalize = true,
    loanAmount,
    downsizeDetails,
  } = req.body as {
    verifiedRoImages?: boolean;
    remarks?: string;
    completedBy?: string;
    homeGpsLat?: number | null;
    homeGpsLng?: number | null;
    homeGpsAccuracy?: number | null;
    finalize?: boolean;
    loanAmount?: number;
    downsizeDetails?: {
      originalAmount?: number;
      revisedAmount?: number;
      isDownsized?: boolean;
      reason?: string;
      remarks?: string;
      updatedAt?: string;
    };
  };

  if (!verifiedRoImages) {
    res.status(400).json({ error: 'Please confirm RO uploaded images are verified.' });
    return;
  }

  const docs = fetchApplicationDocuments(req.params.id);
  const selfieDoc = docs.find((d) => d.slot === 'aocpv_customer_selfie');
  const homeDoc = docs.find((d) => d.slot === 'aocpv_home_image');
  const otherDoc = docs.find((d) => d.slot === 'aocpv_other_image');

  if (!selfieDoc || !homeDoc) {
    res.status(400).json({
      error:
        'Customer Selfie and Home Image (with Lat/Long) must be captured before submitting AOCPV.',
    });
    return;
  }

  const finalHomeLat =
    homeDoc.gpsLat != null && Number.isFinite(Number(homeDoc.gpsLat))
      ? Number(homeDoc.gpsLat)
      : homeGpsLat != null && Number.isFinite(Number(homeGpsLat))
        ? Number(homeGpsLat)
        : null;
  const finalHomeLng =
    homeDoc.gpsLng != null && Number.isFinite(Number(homeDoc.gpsLng))
      ? Number(homeDoc.gpsLng)
      : homeGpsLng != null && Number.isFinite(Number(homeGpsLng))
        ? Number(homeGpsLng)
        : null;

  if (finalHomeLat == null || finalHomeLng == null) {
    res.status(400).json({
      error: 'Home Image requires valid Latitude & Longitude coordinates.',
    });
    return;
  }

  if (homeDoc.gpsLat == null || homeDoc.gpsLng == null) {
    db.prepare(
      'UPDATE documents SET gps_lat = ?, gps_lng = ?, gps_accuracy = ? WHERE id = ?'
    ).run(
      finalHomeLat,
      finalHomeLng,
      homeGpsAccuracy != null ? Number(homeGpsAccuracy) : null,
      homeDoc.id
    );
  }

  const now = new Date().toISOString();
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, any>;

  if (finalize && downsizeDetails?.isDownsized && !(downsizeDetails.reason || '').trim()) {
    res.status(400).json({ error: 'Downsize reason is required when reducing loan amount.' });
    return;
  }

  const aocpvPayload = {
    verifiedRoImages: true,
    remarks: (remarks || '').trim(),
    completedAt: finalize ? now : parsedData.aocpv?.completedAt,
    completedBy: (completedBy || 'AO Field Officer').trim(),
    roImagesVerifiedAt: parsedData.aocpv?.roImagesVerifiedAt || now,
    homeGpsLat: finalHomeLat,
    homeGpsLng: finalHomeLng,
    homeGpsAccuracy: homeGpsAccuracy != null ? Number(homeGpsAccuracy) : null,
  };

  parsedData.aocpv = aocpvPayload;

  if (finalize) {
    if (typeof loanAmount === 'number' && Number.isFinite(loanAmount) && loanAmount > 0) {
      parsedData.loanAmount = loanAmount;
    }
    if (downsizeDetails) {
      parsedData.downsizeDetails = downsizeDetails;
    }
    if (parsedData.stageNotice?.targetStep === 'aocpv-verification') {
      delete parsedData.stageNotice;
    }
  }

  const nextStatus = finalize ? 'PENDING_BM' : 'PENDING_AOCPV';
  const nextStep = finalize ? 'bm-review' : 'post-aocpv-loan-summary';

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run(nextStatus, nextStep, JSON.stringify(parsedData), now, req.params.id);

  if (finalize) {
    logAudit(req.params.id, 'AO_AOCPV_COMPLETED', {
      completedBy: aocpvPayload.completedBy,
      homeGpsLat: finalHomeLat,
      homeGpsLng: finalHomeLng,
      remarks: aocpvPayload.remarks,
      loanAmount: parsedData.loanAmount,
      isDownsized: Boolean(downsizeDetails?.isDownsized),
      downsizeReason: downsizeDetails?.reason || '',
    });
  }

  res.json({
    id: req.params.id,
    status: nextStatus,
    currentStep: nextStep,
    data: parsedData,
    updatedAt: now,
  });
});

app.post('/api/bm/applications/:id/decision', (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const { decision, finalAmount, reason, decidedBy } = req.body as {
    decision?: 'APPROVED' | 'REJECTED';
    finalAmount?: number;
    reason?: string;
    decidedBy?: string;
  };

  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    res.status(400).json({ error: 'Valid BM decision (APPROVED or REJECTED) is required.' });
    return;
  }

  const now = new Date().toISOString();
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, any>;
  const breMax = Math.min(
    105000,
    Math.max(
      55000,
      Number(parsedData.breResult?.approvedLimit || parsedData.approvedLimit || 105000)
    )
  );
  const roSelectedAmount = Number(
    parsedData.downsizeDetails?.originalAmount || parsedData.loanAmount || breMax
  );
  const aoApprovedAmount = Number(
    parsedData.downsizeDetails?.revisedAmount || parsedData.loanAmount || roSelectedAmount
  );
  const cleanReason = (reason || '').trim();
  const cleanDecider = (decidedBy || 'Branch Manager').trim();

  if (decision === 'REJECTED') {
    if (!cleanReason) {
      res.status(400).json({ error: 'Rejection reason is required when rejecting a case.' });
      return;
    }

    const bmDecision = {
      decision: 'REJECTED',
      roSelectedAmount,
      aoApprovedAmount,
      bmFinalAmount: aoApprovedAmount,
      reason: cleanReason,
      decidedBy: cleanDecider,
      decidedAt: now,
    };
    parsedData.bmDecision = bmDecision;

    db.prepare(
      'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
    ).run('REJECTED', 'bm-review', JSON.stringify(parsedData), now, req.params.id);

    logAudit(req.params.id, 'BM_REJECTED', bmDecision);

    res.json({
      id: req.params.id,
      status: 'REJECTED',
      currentStep: 'bm-review',
      data: parsedData,
      updatedAt: now,
    });
    return;
  }

  const resolvedFinal =
    typeof finalAmount === 'number' && Number.isFinite(finalAmount)
      ? Math.round(finalAmount)
      : aoApprovedAmount;

  if (resolvedFinal < 55000 || resolvedFinal > breMax) {
    res.status(400).json({
      error: `BM sanctioned amount must be between ₹55,000 and ₹${breMax.toLocaleString('en-IN')}.`,
    });
    return;
  }

  if (resolvedFinal !== aoApprovedAmount && !cleanReason) {
    res.status(400).json({
      error: 'Please provide a reason when increasing or downsizing the AO-approved amount.',
    });
    return;
  }

  const bmDecision = {
    decision: 'APPROVED',
    roSelectedAmount,
    aoApprovedAmount,
    bmFinalAmount: resolvedFinal,
    reason: cleanReason || 'Approved by Branch Manager',
    decidedBy: cleanDecider,
    decidedAt: now,
  };

  parsedData.loanAmount = resolvedFinal;
  parsedData.bmDecision = bmDecision;
  if (parsedData.stageNotice?.targetStep === 'bm-review') {
    delete parsedData.stageNotice;
  }

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run('PRE_APPROVED', 'bank-method', JSON.stringify(parsedData), now, req.params.id);

  logAudit(req.params.id, 'BM_APPROVED', bmDecision);

  res.json({
    id: req.params.id,
    status: 'PRE_APPROVED',
    currentStep: 'bank-method',
    data: parsedData,
    updatedAt: now,
  });
});

const AO_SEND_BACK_RO_STEPS = new Set([
  'contact-verification',
  'applicant-kyc',
  'applicant-address',
  'co-applicant-kyc',
  'co-applicant-address',
  'bre-check',
  'upload-images',
  'select-loan-amount',
  'review-loan-summary',
]);

app.post('/api/ao/applications/:id/send-back-to-ro', (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const { reason, targetStep, sentBackBy } = req.body as {
    reason?: string;
    targetStep?: string;
    sentBackBy?: string;
  };
  const cleanReason = (reason || '').trim();
  if (!cleanReason) {
    res.status(400).json({ error: 'Reason is required when moving the case back to RO.' });
    return;
  }

  const nextStep =
    targetStep && AO_SEND_BACK_RO_STEPS.has(targetStep) ? targetStep : 'upload-images';
  const cleanSender = (sentBackBy || 'AO Field Officer').trim();
  const now = new Date().toISOString();
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, any>;

  if (parsedData.aocpv) {
    delete parsedData.aocpv.completedAt;
  }
  delete parsedData.bmDecision;

  parsedData.status = 'IN_PROGRESS';
  parsedData.stageNotice = {
    targetStep: nextStep,
    reason: cleanReason,
    fromStatus: existing.status,
    sentBackBy: cleanSender,
    sentBackAt: now,
  };

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run('IN_PROGRESS', nextStep, JSON.stringify(parsedData), now, req.params.id);

  logAudit(req.params.id, 'AO_SENT_BACK_TO_RO', {
    fromStatus: existing.status,
    fromStep: existing.current_step,
    targetStep: nextStep,
    reason: cleanReason,
    sentBackBy: cleanSender,
  });

  res.json({
    id: req.params.id,
    status: 'IN_PROGRESS',
    currentStep: nextStep,
    data: parsedData,
    updatedAt: now,
  });
});

app.post('/api/bm/applications/:id/send-back-to-ao', (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const { reason, targetStep, sentBackBy } = req.body as {
    reason?: string;
    targetStep?: 'aocpv-verification' | 'post-aocpv-loan-summary';
    sentBackBy?: string;
  };
  const cleanReason = (reason || '').trim();
  if (!cleanReason) {
    res.status(400).json({ error: 'Reason is required when moving the case back to AO.' });
    return;
  }

  const nextStep =
    targetStep === 'post-aocpv-loan-summary' ? 'post-aocpv-loan-summary' : 'aocpv-verification';
  const cleanSender = (sentBackBy || 'Branch Manager').trim();
  const now = new Date().toISOString();
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, any>;

  if (parsedData.aocpv) {
    delete parsedData.aocpv.completedAt;
  }
  delete parsedData.bmDecision;

  parsedData.status = 'PENDING_AOCPV';
  parsedData.stageNotice = {
    targetStep: nextStep,
    reason: cleanReason,
    fromStatus: existing.status,
    sentBackBy: cleanSender,
    sentBackAt: now,
  };

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, updated_at = ? WHERE id = ?'
  ).run('PENDING_AOCPV', nextStep, JSON.stringify(parsedData), now, req.params.id);

  logAudit(req.params.id, 'BM_SENT_BACK_TO_AO', {
    fromStatus: existing.status,
    fromStep: existing.current_step,
    targetStep: nextStep,
    reason: cleanReason,
    sentBackBy: cleanSender,
  });

  res.json({
    id: req.params.id,
    status: 'PENDING_AOCPV',
    currentStep: nextStep,
    data: parsedData,
    updatedAt: now,
  });
});

app.post('/api/bm/applications/:id/video-pd', upload.single('file'), (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Recorded Video PD file is required.' });
    return;
  }

  const body = req.body as {
    conductedBy?: string;
    remarks?: string;
    durationSec?: string;
    gpsLat?: string;
    gpsLng?: string;
    gpsAccuracy?: string;
    identityConfirmed?: string;
    termsExplained?: string;
    businessConfirmed?: string;
  };

  const now = new Date().toISOString();
  const fileUrl = `/uploads/${req.params.id}/${req.file.filename}`;
  const gpsLat = body.gpsLat ? Number(body.gpsLat) : null;
  const gpsLng = body.gpsLng ? Number(body.gpsLng) : null;
  const gpsAccuracy = body.gpsAccuracy ? Number(body.gpsAccuracy) : null;

  db.prepare(
    'DELETE FROM documents WHERE application_id = ? AND slot = ?'
  ).run(req.params.id, 'bm_video_pd');

  const docId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO documents (id, application_id, slot, file_name, mime_type, file_url, size_bytes, gps_lat, gps_lng, gps_accuracy, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    docId,
    req.params.id,
    'bm_video_pd',
    req.file.originalname,
    req.file.mimetype,
    fileUrl,
    req.file.size,
    Number.isFinite(gpsLat) ? gpsLat : null,
    Number.isFinite(gpsLng) ? gpsLng : null,
    Number.isFinite(gpsAccuracy) ? gpsAccuracy : null,
    now
  );

  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, any>;
  const videoPd = {
    completed: true,
    completedAt: now,
    conductedBy: (body.conductedBy || 'Branch Manager').trim(),
    remarks: (body.remarks || '').trim(),
    gpsLat: Number.isFinite(gpsLat) ? gpsLat : null,
    gpsLng: Number.isFinite(gpsLng) ? gpsLng : null,
    videoUrl: fileUrl,
    durationSec: body.durationSec ? Number(body.durationSec) : undefined,
    checklist: {
      identityConfirmed: body.identityConfirmed !== 'false',
      termsExplained: body.termsExplained !== 'false',
      businessConfirmed: body.businessConfirmed !== 'false',
    },
  };
  parsedData.videoPd = videoPd;

  db.prepare('UPDATE applications SET data_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(parsedData),
    now,
    req.params.id
  );

  logAudit(req.params.id, 'BM_VIDEO_PD_COMPLETED', {
    conductedBy: videoPd.conductedBy,
    durationSec: videoPd.durationSec,
    gpsLat: videoPd.gpsLat,
    gpsLng: videoPd.gpsLng,
    videoUrl: fileUrl,
  });

  res.json({
    id: req.params.id,
    videoPd,
    document: {
      id: docId,
      slot: 'bm_video_pd',
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileUrl,
      sizeBytes: req.file.size,
      gpsLat: videoPd.gpsLat,
      gpsLng: videoPd.gpsLng,
      gpsAccuracy: Number.isFinite(gpsAccuracy) ? gpsAccuracy : null,
      capturedAt: now,
    },
  });
});

app.get('/api/underwriter/applications', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM applications ORDER BY updated_at DESC LIMIT 50')
    .all() as {
    id: string;
    mobile: string;
    status: string;
    current_step: string;
    data_json: string;
    utr_ref: string | null;
    created_at: string;
    updated_at: string;
  }[];

  const list = rows.map((r) => {
    const docs = fetchApplicationDocuments(r.id);
    const audits = db
      .prepare(
        'SELECT event, details_json, created_at FROM audit_logs WHERE application_id = ? ORDER BY id DESC LIMIT 10'
      )
      .all(r.id) as { event: string; details_json: string | null; created_at: string }[];
    return {
      id: r.id,
      mobile: r.mobile,
      status: r.status,
      currentStep: r.current_step,
      utrRef: r.utr_ref,
      data: JSON.parse(r.data_json),
      documents: docs,
      auditLogs: audits.map((a) => ({
        event: a.event,
        details: a.details_json ? JSON.parse(a.details_json) : null,
        createdAt: a.created_at,
      })),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  res.json({ applications: list });
});

app.post('/api/underwriter/applications/:id/approve', async (req, res) => {
  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const now = new Date().toISOString();
  const parsedData = JSON.parse(existing.data_json || '{}') as Record<string, unknown>;
  delete parsedData.stageNotice;

  let utrRef = `N${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${Math.floor(10000 + Math.random() * 89999)}`;
  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await processLoanUat({
        payload: {
          applicationId: req.params.id,
          ...parsedData,
        },
        bearerToken: tokens.bearerToken,
      });
      utrRef = String(uatRes.utrRef || uatRes.utrNumber || uatRes.disbursementRef || utrRef);
      parsedData.uatDisbursement = uatRes;
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  }

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, utr_ref = ?, updated_at = ? WHERE id = ?'
  ).run('DISBURSED', 'loan-disbursed', JSON.stringify(parsedData), utrRef, now, req.params.id);

  logAudit(req.params.id, 'UNDERWRITER_APPROVED_AND_DISBURSED', { utrRef, uat: isUatMode() });

  res.json({
    id: req.params.id,
    status: 'DISBURSED',
    utrRef,
    updatedAt: now,
  });
});

app.post('/api/underwriter/applications/:id/reject', (req, res) => {
  const { reason } = req.body as { reason?: string };
  const existing = db.prepare('SELECT id FROM applications WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE applications SET status = ?, updated_at = ? WHERE id = ?').run(
    'REJECTED',
    now,
    req.params.id
  );
  logAudit(req.params.id, 'UNDERWRITER_REJECTED', { reason: reason || 'Policy criteria not met' });

  res.json({ id: req.params.id, status: 'REJECTED', updatedAt: now });
});

app.post('/api/underwriter/applications/:id/send-back', (req, res) => {
  const { targetStep, reason, roName } = req.body as {
    targetStep?: string;
    reason?: string;
    roName?: string;
  };

  if (!targetStep || !ROLLBACK_ALLOWED_STEPS.has(targetStep)) {
    res.status(400).json({ error: 'Valid target rollback stage is required.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; current_step: string; data_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const now = new Date().toISOString();
  const data = JSON.parse(existing.data_json || '{}') as Record<string, any>;
  const isPreBre =
    targetStep === 'applicant-address' ||
    targetStep === 'co-applicant-address' ||
    targetStep === 'bre-check';
  const nextStatus = isPreBre
    ? 'DRAFT'
    : targetStep === 'aocpv-verification'
      ? 'PENDING_AOCPV'
      : targetStep === 'bm-review'
        ? 'PENDING_BM'
        : 'PRE_APPROVED';

  // Always reset dual eSign since case details / terms / agreement are being revised
  data.esign = {
    ...(data.esign || {}),
    activeSigner: 'applicant',
    leegalitySessionId: '',
    leegalitySandboxOtp: undefined,
    leegalityOtp: '',
    leegalityVerified: false,
    consentChecked: false,
    proteanAuthorized: false,
    proteanSessionId: '',
    proteanSandboxOtp: undefined,
    proteanOtp: '',
    applicantSigned: false,
    applicantTxnId: '',
    coApplicantSigned: false,
    coApplicantTxnId: '',
    signed: false,
    esignTxnId: '',
  };

  if (isPreBre) {
    data.breResult = null;
    data.termsAccepted = false;
  }
  if (targetStep === 'vkyc-verification') {
    data.vkycCompleted = false;
  }
  if (
    targetStep === 'bank-method' ||
    targetStep === 'open-savings-account' ||
    targetStep === 'select-bank-account' ||
    targetStep === 'account-verification'
  ) {
    if (data.bankDetails) {
      data.bankDetails = { ...data.bankDetails, pennyDropRef: '' };
    }
    if (targetStep === 'bank-method' || targetStep === 'open-savings-account') {
      if (data.savingsAccount) {
        data.savingsAccount = { ...data.savingsAccount, submitted: false };
      }
    }
    data.autoDebitEnabled = false;
    data.mandateId = '';
  }
  if (targetStep === 'enable-auto-debit') {
    data.autoDebitEnabled = false;
    data.mandateId = '';
  }

  const cleanReason = (reason || 'Revision requested by RO Desk').trim();
  const cleanRo = (roName || 'RO Desk').trim();

  data.status = nextStatus;
  data.utrRef = '';
  data.stageNotice = {
    targetStep,
    reason: cleanReason,
    fromStatus: existing.status,
    sentBackBy: cleanRo,
    sentBackAt: now,
  };

  db.prepare(
    'UPDATE applications SET status = ?, current_step = ?, data_json = ?, utr_ref = NULL, updated_at = ? WHERE id = ?'
  ).run(nextStatus, targetStep, JSON.stringify(data), now, req.params.id);

  logAudit(req.params.id, 'RO_SENT_BACK_TO_STAGE', {
    fromStatus: existing.status,
    fromStep: existing.current_step,
    targetStep,
    reason: cleanReason,
    roName: cleanRo,
  });

  res.json({
    id: req.params.id,
    status: nextStatus,
    currentStep: targetStep,
    data,
    updatedAt: now,
  });
});

/* ---------------- KYC Sanity Endpoint ---------------- */
app.post('/api/kyc/check-eligibility', (req, res) => {
  const { panNumber, aadhaarNumber } = req.body as {
    panNumber?: string;
    aadhaarNumber?: string;
  };
  if (!panNumber || !isValidPan(panNumber)) {
    res.status(400).json({ error: 'Valid PAN is required.' });
    return;
  }
  if (!aadhaarNumber || !isValidAadhaarOrVid(aadhaarNumber)) {
    res.status(400).json({ error: 'Valid 12-digit Aadhaar or 16-digit VID is required.' });
    return;
  }
  res.json({
    eligible: true,
    approvedLimit: 105000,
    minLoan: 55000,
    processingFee: 4200,
    interestRate: 20,
  });
});

/* ---------------- BRE (Business Rule Engine) Endpoint ---------------- */
app.post('/api/bre/evaluate', async (req, res) => {
  const {
    applicationId,
    applicantPan,
    applicantAadhaar,
    applicantDob,
    applicantPincode,
    coApplicantPan,
    coApplicantAadhaar,
    coApplicantDob,
    coApplicantPincode,
  } = req.body as {
    applicationId?: string;
    applicantPan?: string;
    applicantAadhaar?: string;
    applicantDob?: string;
    applicantPincode?: string;
    coApplicantPan?: string;
    coApplicantAadhaar?: string;
    coApplicantDob?: string;
    coApplicantPincode?: string;
  };

  if (!applicantPan || !applicantAadhaar || !coApplicantPan || !coApplicantAadhaar) {
    res.status(400).json({ error: 'Applicant and Co-Applicant KYC details are required for BRE.' });
    return;
  }

  let breResult;
  if (isUatMode()) {
    try {
      const tokens = getUatTokens(req);
      const uatRes = await evaluateBreUat({
        stage: '1',
        payload: req.body as Record<string, unknown>,
        bearerToken: tokens.bearerToken,
      });
      const eligible = Boolean(uatRes.eligible ?? uatRes.approved ?? uatRes.decision === 'APPROVED');
      const approvedLimit = Math.min(105000, Number(uatRes.approvedLimit || uatRes.eligibleAmount || 105000));
      breResult = {
        eligible,
        decision: eligible ? ('APPROVED' as const) : ('DECLINED' as const),
        bureauScore: Number(uatRes.bureauScore || uatRes.crifScore || 750),
        approvedLimit: eligible ? approvedLimit : 0,
        rules: Array.isArray(uatRes.rules)
          ? uatRes.rules
          : [
              {
                id: 'uat-bre',
                label: 'Suryoday UAT BRE & CRIF',
                passed: eligible,
                detail: String(uatRes.message || (eligible ? 'Approved by UAT BRE' : 'Declined by UAT BRE')),
              },
            ],
        evaluatedAt: new Date().toISOString(),
        uatPayload: uatRes,
      };
    } catch (err) {
      sendUatError(res, err);
      return;
    }
  } else {
    breResult = evaluateBreRules({
      applicantPan,
      applicantAadhaar,
      applicantDob: applicantDob || '',
      applicantPincode: applicantPincode || '',
      coApplicantPan,
      coApplicantAadhaar,
      coApplicantDob: coApplicantDob || '',
      coApplicantPincode: coApplicantPincode || '',
    });
  }

  if (applicationId) {
    const now = new Date().toISOString();
    const nextStatus = breResult.eligible ? 'PRE_APPROVED' : 'REJECTED';
    db.prepare('UPDATE applications SET status = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      now,
      applicationId
    );
    logAudit(applicationId, 'BRE_EVALUATED', breResult);
  }

  res.json(breResult);
});

app.listen(PORT, '127.0.0.1', () => {
  const dbEngine = getDbEngine();
  console.log(`NTBIL Self-Onboarding API running at http://127.0.0.1:${PORT} (db=${dbEngine})`);
  if (dbEngine === 'mssql') {
    initMssql().then((result) => {
      if (result.connected) {
        console.log(`[mssql] Connected and verified schema on database "${result.database}"`);
      } else {
        console.error(`[mssql] Not connected to "${result.database}": ${result.error}`);
      }
    });
  }
});
