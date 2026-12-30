import { CACHE_TTL_SEC, redis } from './redis';

export const MAX_PAGE = Number(process.env.MAX_PAGE || 100);

export interface PaginationInput {
  page?: string;
  limit?: string;
  offset?: string;
  cursor?: string;
  include?: string;
}

export interface CursorPayload {
  v: string;
  id: string;
}

export function encodeCursor(value: Date | string, id: string): string {
  const v = value instanceof Date ? value.toISOString() : String(value);
  return Buffer.from(JSON.stringify({ v, id }), 'utf8').toString('base64url');
}

export function decodeCursor(cursor?: string): CursorPayload | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof parsed?.v === 'string' && typeof parsed?.id === 'string') {
      return { v: parsed.v, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export function parsePagination(query: PaginationInput, maxLimit = 500) {
  const limit = Math.min(Math.max(Number(query.limit ?? 20), 1), maxLimit);
  const page = Math.max(Number(query.page ?? 1), 1);
  const cursor = decodeCursor(query.cursor);
  const offset =
    query.offset !== undefined
      ? Math.max(Number(query.offset), 0)
      : (page - 1) * limit;

  const includes = new Set(
    (query.include ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  return { page, limit, offset, cursor, rawCursor: query.cursor, includes };
}

export async function getCachedCount(
  cacheKey: string,
  useCache: boolean,
  fetcher: () => Promise<number>
): Promise<number> {
  if (useCache && CACHE_TTL_SEC > 0) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached !== null) return Number(cached);
    } catch {
      // Fallback to DB if Redis is unavailable
    }
  }

  const total = await fetcher();

  if (useCache && CACHE_TTL_SEC > 0) {
    try {
      await redis.set(cacheKey, String(total), 'EX', Math.max(CACHE_TTL_SEC, 30));
    } catch {
      // Non-fatal
    }
  }

  return total;
}

export function paginatedResponse<T>(
  data: T[],
  totalCount: number | string | null,
  limit: number,
  nextCursor: string | null = null
) {
  const total = totalCount === null ? null : Number(totalCount ?? 0);
  const pages = total === null ? null : Math.ceil(total / limit);
  return { total, pages, next_cursor: nextCursor, data };
}
