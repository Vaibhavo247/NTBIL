import sql from 'mssql';
import fs from 'node:fs';
import path from 'node:path';

export type DbEngine = 'mssql' | 'sqlite';

export function getDbEngine(): DbEngine {
  return String(process.env.DB_ENGINE || 'sqlite').trim().toLowerCase() === 'mssql'
    ? 'mssql'
    : 'sqlite';
}

function getMssqlConfig(): sql.config {
  const server = (process.env.DB_SERVER || process.env.SERVER_NAME || '').trim();
  const database = (process.env.DB_NAME || process.env.DATABASE_NAME || 'NTBIL_UAT').trim();
  const user = (process.env.DB_USER || process.env.DB_USERNAME || '').trim();
  const password = process.env.DB_PASSWORD || '';
  const port = Number(process.env.DB_PORT || 1433);
  const encrypt = String(process.env.DB_ENCRYPT || 'true').trim().toLowerCase() !== 'false';
  const trustServerCertificate =
    String(process.env.DB_TRUST_CERT || 'true').trim().toLowerCase() !== 'false';

  return {
    server,
    port,
    database,
    user,
    password,
    pool: {
      max: 20,
      min: 2,
      idleTimeoutMillis: 30000,
    },
    options: {
      encrypt,
      enableArithAbort: true,
      trustServerCertificate,
      requestTimeout: 30000,
    },
  };
}

let poolPromise: Promise<sql.ConnectionPool> | null = null;

export async function getMssqlPool(): Promise<sql.ConnectionPool> {
  if (!poolPromise) {
    const config = getMssqlConfig();
    if (!config.server || !config.user || !config.database) {
      throw new Error(
        'Missing MSSQL configuration. Set DB_SERVER, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD in .env.'
      );
    }
    const pool = new sql.ConnectionPool(config);
    pool.on('error', (err) => {
      console.error('[mssql] Pool error:', err.message);
      poolPromise = null;
    });
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

export async function mssqlQuery<T = Record<string, unknown>>(
  queryText: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const pool = await getMssqlPool();
  const request = pool.request();
  for (const [key, value] of Object.entries(params)) {
    request.input(key, value ?? null);
  }
  const result = await request.query<T>(queryText);
  return result.recordset || [];
}

export async function mssqlExecute(
  queryText: string,
  params: Record<string, unknown> = {}
): Promise<number> {
  const pool = await getMssqlPool();
  const request = pool.request();
  for (const [key, value] of Object.entries(params)) {
    request.input(key, value ?? null);
  }
  const result = await request.query(queryText);
  return result.rowsAffected?.[0] ?? 0;
}

export async function initMssql(): Promise<{ connected: boolean; database: string; error?: string }> {
  const database = (process.env.DB_NAME || process.env.DATABASE_NAME || 'NTBIL_UAT').trim();
  try {
    const pool = await getMssqlPool();
    const schemaPath = path.resolve(process.cwd(), 'server', 'sql', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await pool.request().batch(schemaSql);
    }
    return { connected: true, database };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[mssql] Initialization failed:', message);
    return { connected: false, database, error: message };
  }
}

export async function checkMssqlHealth(): Promise<{ connected: boolean; database: string; error?: string }> {
  const database = (process.env.DB_NAME || process.env.DATABASE_NAME || 'NTBIL_UAT').trim();
  try {
    await mssqlQuery<{ ok: number }>('SELECT 1 AS ok');
    return { connected: true, database };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { connected: false, database, error: message };
  }
}

export async function logAuditMssql(
  applicationId: string,
  event: string,
  details?: unknown
): Promise<void> {
  await mssqlExecute(
    `INSERT INTO dbo.audit_logs (application_id, event, details_json, created_at)
     VALUES (@applicationId, @event, @detailsJson, @createdAt)`,
    {
      applicationId,
      event,
      detailsJson: details ? JSON.stringify(details) : null,
      createdAt: new Date().toISOString(),
    }
  );
}
