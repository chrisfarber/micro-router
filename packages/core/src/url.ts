/* eslint-disable @typescript-eslint/no-explicit-any */
import type { DataArgs, MatchResult, Path } from "./definitions";
import type { MergeData } from "./path";
import type { Search } from "./search";
import { make, type Prettify } from "./util";

/** The data that a url is made from, where all of `search` is optional. */
type UrlInput<P extends Path, S extends Search> = Prettify<
  MergeData<P["_data"], { search?: Partial<S["_data"]> }>
>;

type UrlData<P extends Path, S extends Search> = Prettify<
  MergeData<P["_data"], { search: S["_data"] }>
>;

/** Any `Url`, whatever its path and search are. */
export interface AnyUrl {
  readonly type: "url";
  readonly repr: string;
  readonly path: Path;
  readonly search: Search;
  readonly make: (...args: any) => string;
  readonly match: (str: string) => MatchResult<any>;
  readonly _data: any;
  readonly _input: any;
}

/** A path, along with the search params that belong to it. */
export interface Url<P extends Path, S extends Search> extends AnyUrl {
  readonly path: P;
  readonly search: S;
  readonly make: (...args: DataArgs<UrlInput<P, S>>) => string;
  /**
   * Match a string like `/users?page=2`. Only the path decides whether it
   * matches: search params that are missing or invalid never prevent it.
   */
  readonly match: (str: string) => MatchResult<UrlData<P, S>>;
  readonly _data: UrlData<P, S>;
  readonly _input: UrlInput<P, S>;
}

/** Something that can be linked to and routed. */
export type Target = Path | AnyUrl;
/** The data from matching a path or url. */
export type DataOf<T extends Target> = T["_data"];
/** The data needed to make a path or url. */
export type InputOf<T extends Target> = T extends AnyUrl
  ? T["_input"]
  : T["_data"];

/**
 * Add search params to a path. Their data is nested under `search`.
 *
 * ```ts
 * const Users = url(path("users"), search({ q: matchString }));
 * Users.make({ search: { q: "ann" } }); // => "/users?q=ann"
 * Users.match("/users?q=ann").data; // => { search: { q: "ann" } }
 * ```
 *
 * Unlike a path, a url can't be composed into other paths, because whether they
 * should keep its search params depends on the params. Compose from its `path`
 * instead, and give the result the params that it needs.
 */
/* @__NO_SIDE_EFFECTS__ */
export const url = <P extends Path, S extends Search>(
  path: P,
  search: S,
): Url<P, S> => {
  const keys = Object.keys(search.params).join("&");
  const result: AnyUrl = make({
    type: "url",
    repr: keys ? `${path.repr}?${keys}` : path.repr,
    path,
    search,
    make: (data?: { search?: Record<string, unknown> }) =>
      path.make(data) + search.make(data?.search),
    match: str => {
      const [withoutHash = ""] = str.split("#", 1);
      const start = withoutHash.indexOf("?");
      const pathname = start < 0 ? withoutHash : withoutHash.slice(0, start);
      const query = start < 0 ? "" : withoutHash.slice(start);
      const match = path.match(pathname);
      if (!match.ok) return match;
      return {
        ...match,
        // oxlint-disable-next-line typescript/no-unsafe-assignment
        data: { ...match.data, search: search.parse(query) },
      };
    },
  });
  return result as Url<P, S>;
};
