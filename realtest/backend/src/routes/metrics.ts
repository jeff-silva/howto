import type { Elysia } from 'elysia';
import { register } from '../metrics';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ set }) => {
      set.headers['content-type'] = register.contentType;
      return register.metrics();
    },
    {
      detail: { hide: true },
    }
  );
