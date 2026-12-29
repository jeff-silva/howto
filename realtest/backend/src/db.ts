import postgres from 'postgres';

const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://app:app@database:5432/app';

const maxPool = Number(process.env.DB_POOL_SIZE || 10);

export const sql = postgres(DATABASE_URL, {
  max: maxPool,
  idle_timeout: 20,
  connect_timeout: 10,
});
