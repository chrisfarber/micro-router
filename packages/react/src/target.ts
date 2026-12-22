import type { AnyUrl, Search, Target } from "@micro-router/core";
import type { Location } from "@micro-router/history";

export const isUrl = (target: Target): target is AnyUrl => "type" in target;

/**
 * The part of a query string that `search` reads, in a canonical form. It only
 * changes when the data does, so it can be compared instead of the data.
 */
export const relevantQuery = (search: Search, query: string): string =>
  search.make(search.parse(query) as Record<string, unknown>);

/** The part of the location that `target` is matched against. */
export const relevantLocation = (
  target: Target,
  { pathname, search }: Location,
): string =>
  isUrl(target) ? pathname + relevantQuery(target.search, search) : pathname;
