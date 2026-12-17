import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

export interface DbQueryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>>;
}

export interface DbPool extends DbQueryable {
  connect(): Promise<PoolClient>;
}

export function createPool(connectionString?: string): Pool {
  const url =
    connectionString ??
    process.env.DATABASE_URL ??
    'postgres://postgres:postgres@localhost:5432/insurance_db';
  const useSsl =
    url.includes('sslmode=require') ||
    url.includes('.supabase.co') ||
    url.includes('.supabase.com');

  return new Pool({
    connectionString: url,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
}

export async function withTransaction<T>(
  db: DbPool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function ensureSchema(db: DbQueryable): Promise<void> {
  await db.query(`
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS policy_issued_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS idx_orders_paid_at ON orders (paid_at DESC);
  `);
}
