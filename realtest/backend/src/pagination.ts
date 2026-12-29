export interface PaginationInput {
  page?: string;
  limit?: string;
  offset?: string;
  include?: string;
}

export function parsePagination(query: PaginationInput, maxLimit = 500) {
  const limit = Math.min(Math.max(Number(query.limit ?? 20), 1), maxLimit);
  const page = Math.max(Number(query.page ?? 1), 1);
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

  return { page, limit, offset, includes };
}

export function paginatedResponse<T>(data: T[], totalCount: number | string, limit: number) {
  const total = Number(totalCount ?? 0);
  const pages = Math.ceil(total / limit);
  return { total, pages, data };
}
