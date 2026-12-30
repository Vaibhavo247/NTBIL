import * as crypto from 'node:crypto';
import { UatApiError } from './uatClient.js';

const b64u = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');
const fromB64u = (value: string) => Buffer.from(value, 'base64url');

export function isNtbilBridgeMode(): boolean {
  return String(process.env.UAT_AUTH_MODE || '').trim().toLowerCase() === 'ntbil';
}

export function isExternalWebMode(): boolean {
  const mode = String(process.env.UAT_AUTH_MODE || '').trim().toLowerCase();
  if (mode === 'externalweb') return true;
  if (mode === 'legacy' || mode === 'ntbil') return false;
  const baseUrl = String(process.env.UAT_BASE_URL || '').toLowerCase();
  return baseUrl.includes('suryodayuat.bank.in') || baseUrl.includes('suryoday.bank.in');
}

function getExternalWebBaseUrl(): string {
  return (process.env.UAT_BASE_URL || 'https://msme.suryodayuat.bank.in').replace(/\/+$/, '');
}

function getExternalWebOrigin(): string {
  return (process.env.UAT_WEB_ORIGIN || getExternalWebBaseUrl()).replace(/\/+$/, '');
}

function getTimeoutMs(): number {
  return Math.max(5000, Number(process.env.UAT_TIMEOUT_MS || 25000));
}

function sealJwe(
  header: Record<string, unknown>,
  value: unknown,
  key: Buffer,
  encryptedKey = ''
): string {
  const encodedHeader = b64u(JSON.stringify(header));
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(encodedHeader, 'ascii'));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return [encodedHeader, encryptedKey, b64u(iv), b64u(ciphertext), b64u(cipher.getAuthTag())].join('.');
}

function openDirectJwe<T = Record<string, unknown>>(compact: string, key: Buffer): T {
  const parts = compact.split('.');
  if (parts.length !== 5) {
    throw new UatApiError('Invalid encrypted JWE response from Bank UAT.', 502);
  }
  const iv = fromB64u(parts[2]);
  const ciphertext = fromB64u(parts[3]);
  const tag = fromB64u(parts[4]);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(parts[0], 'ascii'));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plaintext.toString('utf8')) as T;
}

function extractCookieValue(res: Response, cookieName: string): string | null {
  const getSetCookie = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const cookies: string[] = typeof getSetCookie === 'function'
    ? getSetCookie.call(res.headers)
    : res.headers.get('set-cookie')
      ? [res.headers.get('set-cookie') as string]
      : [];
  for (const header of cookies) {
    const first = header.split(';')[0]?.trim();
    if (first && first.startsWith(`${cookieName}=`)) {
      return first.slice(cookieName.length + 1);
    }
  }
  return null;
}

export interface ExternalWebSessionState {
  cookie: string;
  csrfToken: string;
  tabId: string;
  sessionId: string;
  keyId: string;
  requestKey: Buffer;
  responseKey: Buffer;
  expiresAt: number;
  user: Record<string, unknown>;
}

let activeSession: ExternalWebSessionState | null = null;
const pendingCorrelations = new Map<string, string>(); // key -> correlationId

export function getExternalWebSessionStatus() {
  if (!activeSession || activeSession.expiresAt <= Date.now()) {
    return { active: false, baseUrl: getExternalWebBaseUrl() };
  }
  return {
    active: true,
    baseUrl: getExternalWebBaseUrl(),
    sessionId: activeSession.sessionId,
    expiresAt: activeSession.expiresAt,
    mobileNumber: String(activeSession.user.mobileNumber || ''),
  };
}

export function clearExternalWebSession() {
  if (activeSession) {
    activeSession.requestKey.fill(0);
    activeSession.responseKey.fill(0);
  }
  activeSession = null;
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getTimeoutMs());
  try {
    return await fetch(`${getExternalWebBaseUrl()}${path}`, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new UatApiError(`Bank UAT unreachable (${msg}). Check Bank VPN.`, 504);
  } finally {
    clearTimeout(timer);
  }
}

export async function externalWebSendMobileOtp(mobileNumber: string): Promise<{
  correlationId: string;
  raw: Record<string, unknown>;
}> {
  const clean = mobileNumber.replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(clean)) {
    throw new UatApiError('Enter a valid 10-digit Indian mobile number.', 400);
  }

  const res = await rawFetch('/api/externalweb/send-otp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: getExternalWebOrigin(),
    },
    body: JSON.stringify({
      Data: {
        MobileNumber: clean,
        IntFlag: '0',
        CustomerId: '',
        TemplateId: process.env.UAT_OTP_TEMPLATE_ID || 'OTP1328',
        DynamicParam: [{ Value: '', Name: 'otp' }],
      },
    }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = String(json.message || json.error || `UAT send-otp failed (${res.status})`);
    throw new UatApiError(msg, res.status, json);
  }

  const data = (json.Data || {}) as Record<string, unknown>;
  const correlationId = String(data['X-Correlation-ID'] || json.correlationId || '');
  if (!correlationId) {
    throw new UatApiError('Bank UAT send-otp did not return X-Correlation-ID.', 502, json);
  }
  pendingCorrelations.set(clean, correlationId);
  pendingCorrelations.set('latest', correlationId);

  return { correlationId, raw: json };
}

export async function externalWebValidateOnly(input: {
  otp: string;
  mobileNumber?: string;
  correlationId?: string;
}): Promise<{ tempToken: string; correlationId: string; raw: Record<string, unknown> }> {
  const cleanMobile = (input.mobileNumber || '').replace(/\D/g, '').slice(-10);
  const correlationId =
    input.correlationId ||
    (cleanMobile ? pendingCorrelations.get(cleanMobile) : undefined) ||
    pendingCorrelations.get('latest');

  if (!correlationId) {
    throw new UatApiError('Send mobile OTP first before validating.', 400);
  }

  const valRes = await rawFetch('/api/externalweb/validate-otp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: getExternalWebOrigin(),
      'X-Request-ID': 'TNC',
      'X-Correlation-ID': correlationId,
    },
    body: JSON.stringify({
      otp: input.otp.trim(),
      Latitude: 19.014491,
      Longitude: 73.03908,
      IpAddress: '127.0.0.1',
      ...(process.env.UAT_OTP_SOURCE ? { Source: process.env.UAT_OTP_SOURCE } : {}),
    }),
  });

  const valJson = (await valRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!valRes.ok || !valJson.isOtpVerified || !valJson.temproryToken) {
    const msg = String(valJson.message || valJson.error || 'Mobile OTP validation failed on Bank UAT.');
    console.error('[externalweb][validate-otp]', valRes.status, valJson);
    throw new UatApiError(`[validate-otp ${valRes.status}] ${msg}`, valRes.status >= 400 ? valRes.status : 400, valJson);
  }

  return { tempToken: String(valJson.temproryToken), correlationId, raw: valJson };
}

export async function externalWebValidateAndEstablish(input: {
  otp: string;
  mobileNumber?: string;
  correlationId?: string;
}): Promise<ReturnType<typeof getExternalWebSessionStatus>> {
  // Step 1: Validate Mobile OTP
  const { tempToken } = await externalWebValidateOnly(input);

  // Step 2: Establish External Web Cookie Session
  const loginRes = await rawFetch('/api/externalweb/external-web-login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: getExternalWebOrigin(),
      'x-authorization': `Bearer ${tempToken}`,
    },
    body: JSON.stringify({}),
  });

  const loginJson = (await loginRes.json().catch(() => ({}))) as Record<string, unknown>;
  const cookieToken = extractCookieValue(loginRes, '__Host-msme_externalweb');
  if (!loginRes.ok || !cookieToken || !loginJson.csrfToken) {
    const msg = String(loginJson.message || loginJson.error || 'external-web-login failed.');
    console.error('[externalweb][external-web-login]', loginRes.status, loginJson);
    throw new UatApiError(`[external-web-login ${loginRes.status}] ${msg}`, loginRes.status >= 400 ? loginRes.status : 502, loginJson);
  }

  const csrfToken = String(loginJson.csrfToken);
  const tabId = b64u(crypto.randomBytes(16)); // 22 base64url chars
  const cookieHeader = `__Host-msme_externalweb=${cookieToken}`;

  // Step 3: Fetch RSA Challenge
  const chalRes = await rawFetch('/api/externalweb/crypto/challenge', {
    method: 'GET',
    headers: {
      Origin: getExternalWebOrigin(),
      Cookie: cookieHeader,
      'x-csrf-token': csrfToken,
      'x-web-tab-id': tabId,
    },
  });

  const chalJson = (await chalRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!chalRes.ok || !chalJson.serverPublicKey || !chalJson.serverKeyId || !chalJson.challenge) {
    const msg = String(chalJson.message || chalJson.error || 'Failed to fetch crypto challenge.');
    console.error('[externalweb][crypto/challenge]', chalRes.status, chalJson);
    throw new UatApiError(`[crypto/challenge ${chalRes.status}] ${msg}`, chalRes.status >= 400 ? chalRes.status : 502, chalJson);
  }

  const serverKeyId = String(chalJson.serverKeyId);
  const serverPublicKey = crypto.createPublicKey({
    key: Buffer.from(String(chalJson.serverPublicKey), 'base64'),
    format: 'der',
    type: 'spki',
  });
  const challenge = String(chalJson.challenge);
  const sessionId = String(chalJson.sessionId || loginJson.sessionId);
  const expiresAt = Number(chalJson.expiresAt || loginJson.expiresAt);

  // Step 4: Generate session keys & send RSA-OAEP-256 bootstrap JWE
  const keyId = crypto.randomUUID();
  const cek = crypto.randomBytes(32);
  const requestKey = crypto.randomBytes(32);
  const responseKey = crypto.randomBytes(32);

  try {
    const wrappedCek = crypto.publicEncrypt(
      {
        key: serverPublicKey,
        oaepHash: 'sha256',
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      },
      cek
    );

    const encryptedSession = sealJwe(
      { alg: 'RSA-OAEP-256', enc: 'A256GCM', typ: 'msme-session+jwe', kid: serverKeyId },
      {
        v: 2,
        sid: sessionId,
        kid: keyId,
        challenge,
        expiresAt,
        requestKey: b64u(requestKey),
        responseKey: b64u(responseKey),
      },
      cek,
      b64u(wrappedCek)
    );

    const estRes = await rawFetch('/api/externalweb/crypto', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: getExternalWebOrigin(),
        Cookie: cookieHeader,
        'x-csrf-token': csrfToken,
        'x-web-tab-id': tabId,
      },
      body: JSON.stringify({ keyId, encryptedSession }),
    });

    const estJson = (await estRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!estRes.ok || !estJson.encryptedConfirmation) {
      const msg = String(estJson.message || estJson.error || 'Encrypted session establishment failed.');
      console.error('[externalweb][crypto]', estRes.status, estJson);
      throw new UatApiError(`[crypto ${estRes.status}] ${msg}`, estRes.status >= 400 ? estRes.status : 502, estJson);
    }

    // Verify server confirmation decrypts with responseKey
    openDirectJwe(String(estJson.encryptedConfirmation), responseKey);

    clearExternalWebSession();
    activeSession = {
      cookie: cookieHeader,
      csrfToken,
      tabId,
      sessionId: sessionId.toLowerCase(),
      keyId,
      requestKey,
      responseKey,
      expiresAt: Number(estJson.expiresAt || expiresAt),
      user: (loginJson.user as Record<string, unknown>) || {},
    };

    return getExternalWebSessionStatus();
  } finally {
    cek.fill(0);
  }
}

export async function externalWebRequest<T = Record<string, unknown>>(options: {
  path: string; // e.g. '/ekyc-otp' (prefixed with /api/externalweb)
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
}): Promise<T> {
  if (!activeSession || activeSession.expiresAt <= Date.now()) {
    throw new UatApiError(
      'Bank UAT encrypted session not established yet. Verify Mobile OTP first.',
      401
    );
  }

  const method = options.method || 'POST';
  const fullPath = `/api/externalweb${options.path.startsWith('/') ? '' : '/'}${options.path}`;
  const rid = crypto.randomUUID();

  const header = {
    alg: 'dir',
    enc: 'A256GCM',
    typ: 'msme-payload+jwe',
    v: 2,
    kid: activeSession.keyId,
    sid: activeSession.sessionId,
    direction: 'request',
    rid,
    method,
    path: fullPath,
  };

  const compact = sealJwe(header, options.body ?? {}, activeSession.requestKey);
  const headers: Record<string, string> = {
    Origin: getExternalWebOrigin(),
    Cookie: activeSession.cookie,
    'x-csrf-token': activeSession.csrfToken,
    'x-web-tab-id': activeSession.tabId,
    'x-payload-version': '2',
  };

  let bodyStr: string | undefined;
  if (method === 'GET') {
    headers['x-payload-envelope'] = compact;
  } else {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify({ data: compact });
  }

  const res = await rawFetch(fullPath, { method, headers, body: bodyStr });
  const rawJson = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  let decoded: Record<string, unknown> = rawJson;
  if (typeof rawJson.data === 'string' && rawJson.data.split('.').length === 5) {
    decoded = openDirectJwe<Record<string, unknown>>(rawJson.data, activeSession.responseKey);
  }

  if (!res.ok) {
    const msg = String(decoded.message || decoded.error || `Bank UAT request failed (${res.status})`);
    throw new UatApiError(msg, res.status, decoded);
  }

  return decoded as T;
}
