import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const limit = Math.min(Number(query.limit ?? 20), 200);
      const offset = Math.max(Number(query.offset ?? 0), 0);
      const search = query.search?.trim();

      if (search) {
        return sql`
          select id, name, venue, starts_at, created_at
          from ticket_event
          where name ilike ${'%' + search + '%'}
          order by starts_at asc
          limit ${limit}
          offset ${offset}
        `;
      }

      return sql`
        select id, name, venue, starts_at, created_at
        from ticket_event
        order by starts_at asc
        limit ${limit}
        offset ${offset}
      `;
    },
    {
      query: t.Object({
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        search: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search ticket events',
        tags: ['Ticket'],
      },
    }
  );
