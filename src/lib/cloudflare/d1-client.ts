const DEFAULT_ACCOUNT_ID = "ec04c18b607f1e35e2d37101dac92249";
const DEFAULT_DATABASE_ID = "8ae4fe5b-b74f-40bf-aa9b-8690082fd579";

export interface D1QueryMeta {
  size_after?: number;
  changes?: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1QueryResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: D1QueryMeta;
}

export interface D1Statement {
  sql: string;
  params?: unknown[];
}

export function isD1Configured(): boolean {
  if (process.env.PUFFYTRIP_STORAGE_MODE?.trim().toLowerCase() === "local") {
    return false;
  }
  return Boolean(process.env.CLOUDFLARE_API_TOKEN?.trim());
}

export function getD1Config() {
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  const accountId =
    (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim() || DEFAULT_ACCOUNT_ID;
  const databaseId =
    (process.env.CLOUDFLARE_D1_DATABASE_ID || "").trim() || DEFAULT_DATABASE_ID;
  return { apiToken, accountId, databaseId };
}

function sanitizeParams(params?: unknown[]): Array<string | number | boolean | null> {
  if (!Array.isArray(params)) return [];
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === "string" || typeof p === "number" || typeof p === "boolean") {
      return p;
    }
    return String(p);
  });
}

async function postD1Raw<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  databaseIdOverride?: string
): Promise<Array<D1QueryResult<T>>> {
  const { apiToken, accountId, databaseId } = getD1Config();
  if (!apiToken) {
    throw new Error("CLOUDFLARE_API_TOKEN is not configured");
  }
  const dbId = databaseIdOverride || databaseId;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
      accountId
    )}/d1/database/${encodeURIComponent(dbId)}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    }
  );
  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: Array<D1QueryResult<T>>;
  } | null;

  if (!res.ok || !data?.success) {
    const msg =
      data?.errors?.[0]?.message || `D1 API error HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data.result || [];
}

export async function d1Query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
  databaseIdOverride?: string
): Promise<D1QueryResult<T>> {
  const list = await postD1Raw<T>(
    { sql, params: sanitizeParams(params) },
    databaseIdOverride
  );
  return list[0] || { results: [], success: true };
}

export async function d1First<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
  databaseIdOverride?: string
): Promise<T | null> {
  const res = await d1Query<T>(sql, params, databaseIdOverride);
  return res.results?.[0] ?? null;
}

export async function d1Batch(
  statements: D1Statement[],
  databaseIdOverride?: string
): Promise<Array<D1QueryResult>> {
  if (!statements.length) return [];
  const out: Array<D1QueryResult> = [];
  for (let i = 0; i < statements.length; i += 50) {
    const chunk = statements.slice(i, i + 50).map((st) => ({
      sql: st.sql,
      params: sanitizeParams(st.params),
    }));
    const chunkRes = await postD1Raw({ batch: chunk }, databaseIdOverride);
    out.push(...chunkRes);
  }
  return out;
}
