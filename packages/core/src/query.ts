import type { MatchSuccess, Path } from "./definitions";

/** Where the pathname of `input` ends, or -1 if it's all pathname. */
export const pathnameEnd = (input: string): number => {
  const query = input.indexOf("?");
  const hash = input.indexOf("#");
  if (query < 0) return hash;
  return hash < 0 ? query : Math.min(query, hash);
};

/**
 * Add the search params in `input`, whose pathname ends at `end`, to the result
 * of matching `path`, if it has any.
 */
export const addSearch = (
  path: Path,
  match: MatchSuccess,
  input: string,
  end: number,
): MatchSuccess => {
  if (!path.search) return match;
  const query =
    end >= 0 && input[end] === "?" ? input.slice(end).split("#", 1)[0] : "";
  const search: unknown = path.search.parse(query ?? "");
  return { ...match, data: { ...match.data, search } };
};
