import type { Path, Search } from "@micro-router/core";
import type { Location } from "@micro-router/history";

/**
 * The part of a query string that `search` reads, in a canonical form. It only
 * changes when the data does, so it can be compared instead of the data.
 */
export const relevantQuery = (search: Search | null, query: string): string =>
  search ? search.make(search.parse(query) as Record<string, unknown>) : "";

/** The part of the location that `path` reads. */
export const relevantLocation = (
  path: Path,
  { pathname, search }: Location,
): string => pathname + relevantQuery(path.search, search);
