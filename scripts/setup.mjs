import { readFileSync } from 'node:fs';
import pg from 'pg';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
await db.end();
console.log('Database ready');
