import pg from 'pg';
export const pool = globalThis.pgPool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

export const query = async (sql, params) => (await pool.query(sql, params)).rows;

export async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Serialises allocation and quota reset across all server instances.
// Released automatically on COMMIT/ROLLBACK.
export const lock = (c) => c.query('SELECT pg_advisory_xact_lock(1)');

export const isAdmin = (req) =>
  !!process.env.ADMIN_KEY && req.headers.get('x-admin-key') === process.env.ADMIN_KEY;
