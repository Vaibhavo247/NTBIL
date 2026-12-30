import CryptoJS from 'crypto-js';

export class UatApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status = 502, payload?: unknown) {
    super(message);
    this.name = 'UatApiError';
    this.status = status;
    this.payload = payload;
  }
}

export function isUatMode(): boolean {
  return String(process.env.UAT_MODE || '').trim().toLowerCase() === 'true';
}

export function getUatConfig() {
  return {
    baseUrl: (process.env.UAT_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, ''),
    apiKey: (process.env.UAT_API_KEY || '').trim(),
    ssoToken: (process.env.UAT_SSO_TOKEN || '').trim(),
    bearerToken: (process.env.UAT_BEARER_TOKEN || '').trim(),
    timeoutMs: Math.max(3000, Number(process.env.UAT_TIMEOUT_MS || 20000)),
  };
}

/**
 * Encrypts outbound JSON payload to match `/Users/user/Desktop/Backend/middlewares/decrypt-payload-middleware.js`:
 * `{ data: CryptoJS.AES.encrypt(JSON.stringify(body), apiKey).toString() }`
 */
export function encryptUatPayload(body: unknown, apiKey: string): { data: string } {
  const cipher = CryptoJS.AES.encrypt(JSON.stringify(body ?? {}), apiKey).toString();
  return { data: cipher };
}

/**
 * Decrypts inbound `{ encryptedResponse }` from `/Users/user/Desktop/Backend/middlewares/encrypt-response-middleware.js`
 * or passes through plain JSON when unencrypted.
 */
export function decryptUatResponse<T = Record<string, unknown>>(
  raw: unknown,
  apiKey: string
): T {
  if (
    raw &&
    typeof raw === 'object' &&
    'encryptedResponse' in raw &&
    typeof (raw as { encryptedResponse?: unknown }).encryptedResponse === 'string'
  ) {
    const encrypted = (raw as { encryptedResponse: string }).encryptedResponse;
    if (!apiKey) {
      throw new UatApiError('UAT_API_KEY is required to decrypt UAT response.', 500);
    }
    const bytes = CryptoJS.AES.decrypt(encrypted, apiKey);
    const utf8 = bytes.toString(CryptoJS.enc.Utf8);
    if (!utf8) {
      throw new UatApiError('Failed to decrypt UAT response (check UAT_API_KEY).', 502);
    }
    return JSON.parse(utf8) as T;
  }
  return raw as T;
}

export async function uatRequest<T = Record<string, unknown>>(options: {
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  bearerToken?: string;
  ssoToken?: string;
  encrypt?: boolean;
}): Promise<T> {
  const cfg = getUatConfig();
  if (!cfg.apiKey) {
    throw new UatApiError('UAT_API_KEY is not configured in environment.', 500);
  }

  const method = options.method || 'POST';
  const url = `${cfg.baseUrl}${options.path.startsWith('/') ? '' : '/'}${options.path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': cfg.apiKey,
    'app-version': process.env.UAT_APP_VERSION || '1.0.39',
  };

  const bearer = options.bearerToken || cfg.bearerToken;
  if (bearer) {
    headers.Authorization = bearer.startsWith('Bearer ') ? bearer : `Bearer ${bearer}`;
  }

  const sso = options.ssoToken || cfg.ssoToken;
  if (sso) {
    headers['x-authorization'] = sso.startsWith('Bearer ') ? sso : `Bearer ${sso}`;
  }

  let requestBody: string | undefined;
  if (method !== 'GET' && options.body !== undefined) {
    const shouldEncrypt = options.encrypt !== false;
    requestBody = JSON.stringify(
      shouldEncrypt ? encryptUatPayload(options.body, cfg.apiKey) : options.body
    );
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: requestBody,
      signal: controller.signal,
    });
    const rawJson = await res.json().catch(() => ({}));
    const decoded = decryptUatResponse<T & { message?: string; error?: string }>(
      rawJson,
      cfg.apiKey
    );

    if (!res.ok) {
      throw new UatApiError(
        decoded?.message || decoded?.error || `UAT request failed (${res.status})`,
        res.status,
        decoded
      );
    }

    return decoded;
  } catch (err) {
    if (err instanceof UatApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new UatApiError(`UAT backend timed out after ${cfg.timeoutMs}ms`, 504);
    }
    throw new UatApiError(
      err instanceof Error ? `Unable to reach UAT backend: ${err.message}` : 'UAT request failed',
      502
    );
  } finally {
    clearTimeout(timer);
  }
}
