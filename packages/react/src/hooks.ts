import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useNavigator } from "./provider";
import { relevantLocation, relevantQuery } from "./target";
import type { DataOf, MatchResult, Search, Target } from "@micro-router/core";

export const useLocation = () => {
  const navigator = useNavigator();
  const subscribe = useCallback(
    (onChange: () => void) => navigator.listen(onChange),
    [navigator],
  );
  return useSyncExternalStore(subscribe, () => navigator.location);
};

export type PathMatchOpts = { exact?: boolean };
/**
 * Match a path against the current location's pathname, like `path.match()`. A
 * url also reads its search params.
 *
 * With `exact`, a match that doesn't consume the entire pathname is reported
 * as `{ ok: false }`.
 */
export const usePathMatch = <P extends Target>(
  path: P,
  opts?: PathMatchOpts,
): MatchResult<DataOf<P>> => {
  const { exact } = opts ?? {};
  const location = relevantLocation(path, useLocation());
  return useMemo(() => {
    const match = path.match(location);
    return match.ok && exact && !match.exact ? { ok: false } : match;
  }, [location, path, exact]);
};

/**
 * Read search params from the current location, whichever route is active. The
 * component only re-renders when the value of one of these params changes, and
 * the same data is returned until then.
 */
export const useSearch = <Data>(search: Search<Data>): Data => {
  const navigator = useNavigator();
  const subscribe = useCallback(
    (onChange: () => void) => navigator.listen(onChange),
    [navigator],
  );
  const query = useSyncExternalStore(subscribe, () =>
    relevantQuery(search, navigator.location.search),
  );
  return useMemo(() => search.parse(query), [search, query]);
};
