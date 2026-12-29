import type { Elysia } from 'elysia';
import { sql } from '../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async () => {
      await sql`select 1`;
      return { status: 'ok', runtime: 'bun+elysia' };
    },
    {
      detail: { summary: 'Healthcheck', tags: ['System'] },
    }
  );
