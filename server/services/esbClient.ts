import crypto from 'node:crypto';
import fs from 'node:fs';
import { UatApiError } from './uatClient.js';

export function isEsbMode(): boolean {
  return String(process.env.UAT_AUTH_MODE || '').trim().toLowerCase() === 'esb';
}

function getEsbConfig() {
  const baseUrl = (process.env.ESB_BASE_URL || process.env.BACKEND_BASE_URL || '').replace(/\/+$/, '');
  const apiKey = (process.env.ESB_API_KEY || process.env.BACKEND_API_KEY || '').trim();
  return {
    baseUrl,
    apiKey,
    otacSmsPath: process.env.ESB_OTAC_SMS_PATH || process.env.OTAC_SMS_API || '',
    otacValidatePath: process.env.ESB_OTAC_VALIDATE_PATH || process.env.OTAC_OTP_VALIDATE || '',
    ekycOtpPath: process.env.ESB_EKYC_OTP_PATH || process.env.EKYC_OTP || '',
    ekycV2Path: process.env.ESB_EKYC_V2_PATH || process.env.EKYC_V2 || '',
    panVerifyPath: process.env.ESB_PAN_VERIFY_PATH || process.env.PAN_CARD_VERIFICATION_API || '',
    udyamVerifyPath: process.env.ESB_UDYAM_VERIFY_PATH || process.env.UDHYAM_AADHAR || '',
    udyamOtpPath: process.env.ESB_UDYAM_OTP_PATH || process.env.UDHYAM_OTP || '',
    udyamOtpVerifyPath: process.env.ESB_UDYAM_OTP_VERIFY_PATH || process.env.UDHYAM_OTP_VERIFY || '',
    brePath: process.env.ESB_BRE_PATH || process.env.NTBVL_BRE_API || process.env.BRE_API || '',
    pennyDropPath:
      process.env.ESB_PENNY_DROP_PATH || process.env.PENNY_DROP_ACCOUNT_VERIFICATION_ESB || '',
    cifCreationPath: process.env.ESB_CIF_CREATION_PATH || process.env.CIF_CREATION_API || '',
    accountCreationPath:
      process.env.ESB_ACCOUNT_CREATION_PATH || process.env.ACCOUNT_CREATION_API || '',
    loanCreationPath: process.env.ESB_LOAN_CREATION_PATH || process.env.LOAN_CREATION || '',
    loanDisbursementPath:
      process.env.ESB_LOAN_DISBURSEMENT_PATH || process.env.LOAN_DISBURSEMENT || '',
    ekycAc: process.env.ESB_EKYC_AC || process.env.EKYC_AC || '',
    ekycSa: process.env.ESB_EKYC_SA || process.env.EKYC_SA || '',
    ekycLk: process.env.ESB_EKYC_LK || process.env.EKYC_LK || '',
    ekycCertCi: process.env.ESB_EKYC_CERT_CI || process.env.EKYC_CERTIFICATE_EXP_DATE || '',
    ekycCertFile: process.env.ESB_EKYC_CERT_FILE || '',
    hsmKey: process.env.ESB_HSM_KEY || '',
    otpTemplateId: process.env.ESB_OTP_TEMPLATE_ID || 'OTP1328',
    timeoutMs: Math.max(5000, Number(process.env.UAT_TIMEOUT_MS || 25000)),
  };
}

function randomAlphaNum(length = 14): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildEsbUrl(path: string, query: Record<string, string> = {}): string {
  const cfg = getEsbConfig();
  if (!cfg.baseUrl || !cfg.apiKey) {
    throw new UatApiError('ESB_BASE_URL and ESB_API_KEY must be set in .env.', 500);
  }
  const url = new URL(`${cfg.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`);
  const params = new URLSearchParams({ ...query, api_key: cfg.apiKey });
  url.search = params.toString();
  return url.toString();
}

function extractTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1].trim() : '';
}

function extractAttr(tagXml: string, attr: string): string {
  const m = tagXml.match(new RegExp(`\\b${attr}="([^"]*)"`, 'i'));
  return m ? m[1] : '';
}

function decryptHsmData(hsmData: string, hsmKey: string): string {
  const keyBuf = Buffer.from(hsmKey);
  const derivedKey = Buffer.concat([keyBuf, keyBuf.slice(0, 8)], 24);
  const iv = Buffer.alloc(8);
  const decipher = crypto.createDecipheriv('des-ede3-cbc', derivedKey, iv);
  let decrypted = decipher.update(Buffer.from(hsmData, 'base64'), undefined, 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function parseAadhaarFromEsbXml(xmlResponse: string) {
  const cfg = getEsbConfig();
  const hsmData = extractTag(xmlResponse, 'HsmData');
  if (!hsmData) {
    throw new UatApiError('Aadhaar e-KYC verification failed (no HsmData in ESB response).', 422);
  }
  if (!cfg.hsmKey) {
    throw new UatApiError('ESB_HSM_KEY is not configured in .env.', 500);
  }

  const decryptedXml = decryptHsmData(hsmData, cfg.hsmKey);
  const uidMatch = decryptedXml.match(/<UidData\b([^>]*)>([\s\S]*?)<\/UidData>/i);
  const uidAttrs = uidMatch ? uidMatch[1] : '';
  const uidBody = uidMatch ? uidMatch[2] : decryptedXml;

  const poiMatch = uidBody.match(/<Poi\b([^>]*)\/?>/i);
  const poaMatch = uidBody.match(/<Poa\b([^>]*)\/?>/i);
  const pht = extractTag(uidBody, 'Pht');
  const prnMatch = decryptedXml.match(/<Prn\b[^>]*>([\s\S]*?)<\/Prn>/i);

  const poiAttrs = poiMatch ? poiMatch[1] : '';
  const poaAttrs = poaMatch ? poaMatch[1] : '';

  return {
    aadharResponseCode: prnMatch ? prnMatch[1].trim() : '',
    aadharDetails: {
      name: extractAttr(poiAttrs, 'name'),
      aadhardob: extractAttr(poiAttrs, 'dob'),
      gender: extractAttr(poiAttrs, 'gender'),
      aadharNo: extractAttr(uidAttrs, 'uid'),
      fatherName: extractAttr(poaAttrs, 'co').replace(/^S\/O\s+/i, ''),
      address: [
        extractAttr(poaAttrs, 'house'),
        extractAttr(poaAttrs, 'street'),
        extractAttr(poaAttrs, 'lm'),
        extractAttr(poaAttrs, 'loc'),
        extractAttr(poaAttrs, 'dist'),
      ]
        .filter(Boolean)
        .join(' ')
        .trim(),
      city: extractAttr(poaAttrs, 'vtc'),
      state: extractAttr(poaAttrs, 'state'),
      pincode: extractAttr(poaAttrs, 'pc'),
      photoUrl: pht ? `data:image/jpeg;base64,${pht}` : '',
    },
  };
}

export async function esbSendMobileOtp(mobileNumber: string) {
  const cfg = getEsbConfig();
  if (!cfg.otacSmsPath) {
    throw new UatApiError('ESB_OTAC_SMS_PATH is not configured in .env.', 500);
  }
  const clean = mobileNumber.replace(/\D/g, '').slice(-10);
  const correlationId = randomAlphaNum(14);
  const url = buildEsbUrl(cfg.otacSmsPath);

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'X-Request-ID': 'TNC',
      'Content-Type': 'application/json',
      'X-Correlation-ID': correlationId,
    },
    body: JSON.stringify({
      Data: {
        MobileNumber: clean,
        IntFlag: '0',
        CustomerId: '',
        TemplateId: cfg.otpTemplateId,
        DynamicParam: [{ Value: '', Name: 'otp' }],
      },
    }),
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new UatApiError(`ESB send-otp failed (${res.status})`, res.status, json);
  }
  const data = (json.Data || {}) as Record<string, unknown>;
  return {
    sessionId: String(data['X-Correlation-ID'] || correlationId),
    raw: json,
  };
}

export async function esbValidateMobileOtp(otp: string, correlationId: string) {
  const cfg = getEsbConfig();
  if (!cfg.otacValidatePath) {
    throw new UatApiError('ESB_OTAC_VALIDATE_PATH is not configured in .env.', 500);
  }
  const url = buildEsbUrl(cfg.otacValidatePath, {
    OTP: otp.trim(),
    TransactionType: 'D',
  });

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'X-Request-ID': 'TNC',
      'Content-Type': 'application/json',
      'X-Correlation-ID': correlationId,
    },
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const code = String(((json.Data || {}) as Record<string, unknown>).TransactionCode || '');
  if (!res.ok || code !== '00') {
    throw new UatApiError('Invalid or expired mobile OTP.', 400, json);
  }
  return { verified: true, isOtpVerified: true, raw: json };
}

export async function esbSendAadhaarOtp(aadhaarOrVid: string) {
  const cfg = getEsbConfig();
  if (!cfg.ekycOtpPath) {
    throw new UatApiError('ESB_EKYC_OTP_PATH is not configured in .env.', 500);
  }
  const clean = aadhaarOrVid.replace(/\D/g, '');
  const typ = clean.length === 16 ? 'V' : 'A';
  const stan = String(Math.floor(100000 + Math.random() * 900000));
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const mmdd = `${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hhmmss = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  const xmlPayload = [
    '<OtpRequest>',
    '  <TransactionInfo>',
    `    <Pan>6080220${escapeXml(clean)}</Pan>`,
    '    <Proc_Code>130000</Proc_Code>',
    `    <Transm_Date_time>${mmdd}${hhmmss}</Transm_Date_time>`,
    `    <Stan>${stan}</Stan>`,
    `    <Local_Trans_Time>${hhmmss}</Local_Trans_Time>`,
    `    <Local_date>${mmdd}</Local_date>`,
    '    <Mcc>6012</Mcc>',
    '    <Pos_entry_mode>019</Pos_entry_mode>',
    '    <Pos_code>05</Pos_code>',
    '    <AcqId>200217</AcqId>',
    `    <RRN>${mmdd}${stan}</RRN>`,
    '    <CA_Tid>register</CA_Tid>',
    '    <CA_ID>SRY000000008000</CA_ID>',
    '    <CA_TA>Koramangala 2nd Block BANGALORE KAIN</CA_TA>',
    '  </TransactionInfo>',
    `  <Otp uid="${escapeXml(clean)}" ac="${escapeXml(cfg.ekycAc)}" sa="${escapeXml(cfg.ekycSa)}" ver="2.5" txn="${stan}" lk="${escapeXml(cfg.ekycLk)}" type="${typ}">`,
    '    <Opts ch="01"/>',
    '  </Otp>',
    '</OtpRequest>',
  ].join('\n');

  const url = buildEsbUrl(cfg.ekycOtpPath);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/xml',
      Accept: 'application/xml',
      'X-Correlation-ID': randomAlphaNum(14),
    },
    body: xmlPayload,
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  const xmlText = await res.text();
  const responseCode = extractTag(xmlText, 'ResponseCode');
  if (!res.ok || (responseCode && responseCode !== '00')) {
    throw new UatApiError(
      `ESB Aadhaar OTP failed (${res.status}, ResponseCode=${responseCode || 'N/A'})`,
      res.status >= 400 ? res.status : 400,
      { xml: xmlText }
    );
  }

  return {
    sessionId: stan,
    stan,
    xml: xmlText,
  };
}

export async function esbVerifyAadhaarOtp(input: {
  aadhaarOrVid: string;
  otp: string;
  stan: string;
}) {
  const cfg = getEsbConfig();
  if (!cfg.ekycV2Path || !cfg.ekycCertFile) {
    throw new UatApiError('ESB_EKYC_V2_PATH and ESB_EKYC_CERT_FILE must be configured in .env.', 500);
  }

  const clean = input.aadhaarOrVid.replace(/\D/g, '');
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const mmdd = `${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hhmmss = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ts = now.toISOString().slice(0, 19);

  // UIDAI PID block encryption (AES-256-GCM + RSA-PKCS1 session key)
  const pidXml = `<Pid ts="${ts}" ver="2.0" wadh=""><Pv otp="${escapeXml(input.otp.trim())}"/></Pid>`;
  const sessionKey = crypto.randomBytes(32);
  const tsBytes = Buffer.from(ts, 'utf8');
  const iv = tsBytes.subarray(tsBytes.length - 12);
  const aad = tsBytes.subarray(tsBytes.length - 16);

  const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey, iv);
  cipher.setAAD(aad);
  const encPid = Buffer.concat([cipher.update(pidXml, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  const base64PidBlock = Buffer.concat([tsBytes, encPid]).toString('base64');

  const sha = crypto.createHash('sha256').update(pidXml, 'utf8').digest();
  const hmacCipher = crypto.createCipheriv('aes-256-gcm', sessionKey, iv);
  hmacCipher.setAAD(aad);
  const encHmac = Buffer.concat([hmacCipher.update(sha), hmacCipher.final(), hmacCipher.getAuthTag()]);
  const finalHmac = encHmac.toString('base64');

  const certPem = fs.readFileSync(cfg.ekycCertFile, 'utf8');
  const encSkey = crypto
    .publicEncrypt({ key: certPem, padding: crypto.constants.RSA_PKCS1_PADDING }, sessionKey)
    .toString('base64');

  const xmlPayload = [
    '<KycRequest>',
    '  <TransactionInfo>',
    `    <Pan>6080220${escapeXml(clean)}</Pan>`,
    '    <Proc_Code>130000</Proc_Code>',
    `    <Transm_Date_time>${mmdd}${hhmmss}</Transm_Date_time>`,
    `    <Stan>${escapeXml(input.stan)}</Stan>`,
    `    <Local_Trans_Time>${hhmmss}</Local_Trans_Time>`,
    `    <Local_date>${mmdd}</Local_date>`,
    '    <Mcc>6012</Mcc>',
    '    <Pos_entry_mode>019</Pos_entry_mode>',
    '    <Pos_code>05</Pos_code>',
    '    <AcqId>200217</AcqId>',
    `    <RRN>${mmdd}${escapeXml(input.stan)}</RRN>`,
    '    <CA_Tid>register</CA_Tid>',
    '    <CA_ID>SRY000000008000</CA_ID>',
    '    <CA_TA>Koramangala 2nd Block BANGALORE KAIN</CA_TA>',
    '  </TransactionInfo>',
    '  <KycReqInfo ver="2.5" ra="O" rc="Y" pfr="Y" lr="Y" de="Y">',
    `    <Auth ac="${escapeXml(cfg.ekycAc)}" tid="" sa="${escapeXml(cfg.ekycSa)}" txn="UKC:${escapeXml(input.stan)}" lk="${escapeXml(cfg.ekycLk)}" uid="${escapeXml(clean)}" ver="2.5" rc="Y">`,
    '      <Uses pi="n" pa="n" pfa="n" pin="n" bio="n" otp="y"/>',
    '      <Meta rdsId="" rdsVer="" dpId="" dc="" mi="" mc=""/>',
    `      <Skey ci="${escapeXml(cfg.ekycCertCi)}">${encSkey}</Skey>`,
    `      <Data type="X">${base64PidBlock}</Data>`,
    `      <Hmac>${finalHmac}</Hmac>`,
    '    </Auth>',
    '  </KycReqInfo>',
    '</KycRequest>',
  ].join('\n');

  const url = buildEsbUrl(cfg.ekycV2Path);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/xml',
      Accept: 'application/xml',
      'X-Correlation-ID': randomAlphaNum(14),
    },
    body: xmlPayload,
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  const xmlText = await res.text();
  if (!res.ok) {
    throw new UatApiError(`ESB eKYC v2 failed (${res.status})`, res.status, { xml: xmlText });
  }
  return parseAadhaarFromEsbXml(xmlText);
}

/* ---------------- Stateless ESB JSON Endpoint Adapters ---------------- */

async function esbJsonRequest<T = Record<string, unknown>>(options: {
  path: string;
  envName: string;
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  query?: Record<string, string>;
  extraHeaders?: Record<string, string>;
}): Promise<T> {
  const cfg = getEsbConfig();
  if (!options.path) {
    throw new UatApiError(`${options.envName} is not configured in .env.`, 500);
  }
  const method = options.method || 'POST';
  const url = buildEsbUrl(options.path, options.query);
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': 'TNC',
      'X-Correlation-ID': randomAlphaNum(14),
      ...(options.extraHeaders || {}),
    },
    body: method === 'GET' ? undefined : JSON.stringify(options.body ?? {}),
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new UatApiError(
      String(json.message || json.error || `ESB ${options.envName} failed (${res.status})`),
      res.status,
      json
    );
  }
  return json as T;
}

export async function esbVerifyPan(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.panVerifyPath,
    envName: 'PAN_CARD_VERIFICATION_API',
    body,
  });
}

export async function esbVerifyUdyam(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.udyamVerifyPath,
    envName: 'UDHYAM_AADHAR',
    body,
  });
}

export async function esbEvaluateBre(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.brePath,
    envName: 'NTBVL_BRE_API / BRE_API',
    body,
  });
}

export async function esbPennyDrop(accountId: string, body: Record<string, unknown> = {}) {
  const cfg = getEsbConfig();
  const path = cfg.pennyDropPath.replace('{accountid}', encodeURIComponent(accountId));
  return esbJsonRequest({
    path,
    envName: 'PENNY_DROP_ACCOUNT_VERIFICATION_ESB',
    body,
  });
}

export async function esbCreateCif(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.cifCreationPath,
    envName: 'CIF_CREATION_API',
    body,
  });
}

export async function esbCreateAccount(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.accountCreationPath,
    envName: 'ACCOUNT_CREATION_API',
    body,
  });
}

export async function esbCreateLoan(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.loanCreationPath,
    envName: 'LOAN_CREATION',
    body,
  });
}

export async function esbDisburseLoan(body: Record<string, unknown>) {
  const cfg = getEsbConfig();
  return esbJsonRequest({
    path: cfg.loanDisbursementPath,
    envName: 'LOAN_DISBURSEMENT',
    body,
  });
}

