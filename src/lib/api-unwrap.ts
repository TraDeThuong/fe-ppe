import type { PaginationMeta } from "@/types";

export interface UnwrapPaginatedOptions<T> {
  normalizer?: (item: unknown) => T;
  defaultMeta?: PaginationMeta;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isRawAxiosResponse(value: Record<string, unknown>): boolean {
  return "status" in value && "headers" in value;
}

function applyNormalizer<T>(items: unknown[], normalizer?: (item: unknown) => T): T[] {
  return normalizer ? items.map(normalizer) : (items as T[]);
}

/**
 * Unwrap một bản ghi / payload đơn lẻ từ response của apiClient
 * (vốn đã được interceptor bóc lớp `{ success, data }` ở hầu hết endpoint,
 * nhưng vẫn giữ phòng thủ nếu nhận về `{ data }` hoặc payload trần).
 */
export function unwrapData<T>(res: unknown): T {
  if (isRecord(res) && "data" in res && res.data !== undefined && !isRawAxiosResponse(res)) {
    return res.data as T;
  }
  return res as T;
}

/**
 * Unwrap danh sách mảng từ payload trần `[...]`, `{ data: [...] }`, `{ items: [...] }`
 * hoặc dạng lồng `{ data: { data | items } }`.
 */
export function unwrapArray<T>(res: unknown, normalizer?: (item: unknown) => T): T[] {
  if (!res) return [];
  if (Array.isArray(res)) return applyNormalizer(res, normalizer);
  if (!isRecord(res)) return [];

  if (Array.isArray(res.data)) return applyNormalizer(res.data, normalizer);
  if (Array.isArray(res.items)) return applyNormalizer(res.items, normalizer);

  if (isRecord(res.data)) {
    if (Array.isArray(res.data.data)) return applyNormalizer(res.data.data, normalizer);
    if (Array.isArray(res.data.items)) return applyNormalizer(res.data.items, normalizer);
  }

  return [];
}

/**
 * Unwrap danh sách phân trang `{ items, meta }`, hỗ trợ optional `normalizer`
 * cho từng phần tử và `defaultMeta` khi caller cần `meta` luôn xác định.
 */
export function unwrapPaginated<T>(
  res: unknown,
  options: { normalizer?: (item: unknown) => T; defaultMeta: PaginationMeta },
): { items: T[]; meta: PaginationMeta };
export function unwrapPaginated<T>(
  res: unknown,
  normalizerOrOptions?: ((item: unknown) => T) | UnwrapPaginatedOptions<T>,
): { items: T[]; meta?: PaginationMeta };
export function unwrapPaginated<T>(
  res: unknown,
  normalizerOrOptions?: ((item: unknown) => T) | UnwrapPaginatedOptions<T>,
): { items: T[]; meta?: PaginationMeta } {
  const options: UnwrapPaginatedOptions<T> =
    typeof normalizerOrOptions === "function"
      ? { normalizer: normalizerOrOptions }
      : (normalizerOrOptions ?? {});
  const { normalizer, defaultMeta } = options;

  if (!res) {
    return defaultMeta ? { items: [], meta: defaultMeta } : { items: [] };
  }

  if (Array.isArray(res)) {
    const items = applyNormalizer(res, normalizer);
    if (!defaultMeta) return { items };
    return {
      items,
      meta: {
        page: 1,
        limit: items.length || defaultMeta.limit,
        total: items.length,
        totalPages: items.length > 0 ? 1 : 0,
      },
    };
  }

  if (!isRecord(res)) {
    return defaultMeta ? { items: [], meta: defaultMeta } : { items: [] };
  }

  const nestedData = isRecord(res.data) ? res.data : undefined;
  const rawItems = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.items)
      ? res.items
      : nestedData && Array.isArray(nestedData.data)
        ? nestedData.data
        : nestedData && Array.isArray(nestedData.items)
          ? nestedData.items
          : [];

  const items = applyNormalizer(rawItems, normalizer);
  const meta = (res.meta ?? nestedData?.meta ?? defaultMeta) as PaginationMeta | undefined;
  return { items, meta };
}
