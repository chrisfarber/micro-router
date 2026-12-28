# @micro-router/core

## 0.2.0

### Minor Changes

- 8829b75: Rebuild the router as a trie. This required re-tooling the structure
  of the core package quite a bit; it's now no longer based around parser
  combinators. Instead, path segments are promoted to a first-class concept, and
  the path() constructor builds objects that retain a list of their individual
  segments. This allows the router to build a trie data structure. Adding paths
  to a router is now slightly more expensive, as we maintain the trie instead of
  simply appending paths to an array, however the speedup at dispatch time is
  very significant. Despite the significance of this change, the DSL for
  constructing routes remains _mostly_ the same.

  Additionally, URL encoding is now handled properly.

  There are some breaking changes:

  - `Path.path` is now `Path.repr`
  - Several segment constructors have had breaking changes to their APIs;
    path(), string(), and number() should behave as they did before, but, most
    other segment constructors have had breaking changes.
  - The router no longer accepts `partialMatch`, either when it's constructed or
    when dispatching. Instead, register a route with `.onPrefix()` to have it
    match any input that starts with its path; its handler receives the rest of
    the input, decoded, as `rest: string[]`. Routes registered with `.on()` only
    match the entire input, and are preferred over a prefix route that matches
    the same input.
  - Match results report `exact: boolean` and `rest: string[]` instead of
    `remaining: string`, and `isExactMatch()` has been removed. A match is exact
    when it consumes the entire input, which leaves `rest` empty; that includes
    a prefix route matching its own path.
  - Router handlers now receive a `MatchSuccess`, the same type that
    `Path.match()` returns. The `RouteMatch` type has been removed.
  - The root path, `path()`, is now a prefix of every path, like any other path.
  - `route()` and `match()` now give their component the path's data as a single
    `data` prop, instead of as individual props: `({ data }) => ...`. A path
    without data passes `null`, not `{}`. Any kind of component works, including
    `lazy()`, `memo()` and class components, and data can be named `key`.
  - `RouteComponent.Matched` is now the component that was given to `route()` or
    `match()`.
  - Route components also receive `exact` and `rest`, so a `match()` component
    can see the rest of the pathname. `RouteProps<P>` types a route component's
    props.
  - `usePathMatch()` now returns the same `MatchResult` as `path.match()`, which
    can be destructured, instead of a `[matched, data]` tuple.
  - `<Link>` takes a path's data only through its `data` prop, not as inline
    props. In exchange, it accepts every attribute of an `<a>` except `href`,
    including `onClick`, `target` and callback refs, and a new `replace` prop.
    Links to other origins, `mailto:` links, and anchors with a `target` or
    `download` are now left to the browser. `useClientSideNavigation()` takes
    the same `{ to, data, replace }` object. The `LinkBaseProps`,
    `LinkDataProps` and `PathDataCanBeInlineLinkProps` types have been removed.
  - `<Link>` now sets `aria-current="page"` when it links to the current page,
    by an exact match of the pathname, unless `aria-current` is given
    explicitly.

- 7ca6262: Using the data of a path that stores two values under the same key,
  like `path(string("id"), string("id"))`, is now a type error that names the
  key. Previously one value silently replaced the other.
- 7ca6262: Add `optional()`, for groups of segments that a path can match with
  or without. The data that a group captures is nested under its key. When all
  of a path's data is optional, it can be omitted from `make()`, `<Link>`, and
  the navigator's `push()` and `replace()`.

  Breaking: `Path` no longer has `segments` or `captures`. It has `parts`, which
  includes groups, and `variants`, which has the segments and captures of each
  combination of groups. Segments no longer have `optional`.

- 56363d4: Add typed search params. `search()` defines a set of params, and
  `withDefault()` and `many()` describe how they're read. Pass a search as the
  last argument to `path()` to add it to the path. Its data is nested under
  `search`, in matches, routers, routes, links and the navigator. Paths don't
  get the search params of the paths they're composed from. `useSearch()` reads
  params in any component.

  `path.match()` and `router.dispatch()` now accept a query string and hash
  after the pathname. Previously they were treated as part of the last segment.

  Also add the `matchString` and `matchEnum()` codecs.

### Patch Changes

- f829986: `MatchFailure` now declares the fields of `MatchSuccess` as absent,
  so a `MatchResult` can be destructured, as in
  `const { ok, data } = path.match(url)`, with `ok` narrowing the rest. At
  runtime a failure is still `{ ok: false }`.
- 7ca6262: `path.match()` is faster, particularly in Fastly Compute. It also
  returns `null` as the data of a path whose segments don't produce any, like
  the router does, rather than `{}`.
- 7ca6262: Case-insensitive matching no longer depends on the runtime's locale.
  This also fixes a crash in Fastly Compute after a few matches of a
  `textEnum()`.
- a7c56c4: Fix quadratic-time backtracking in `number()` when matching long
  segments of digits that aren't valid numbers (e.g. `1111…x`), which could be
  used to burn CPU on servers.
- 1390299: `make()` no longer lets data change the structure of a URL. Data
  values that percent-encoding can't make safe as a path segment (`""`, `.` and
  `..`) are now written as `,`, `,.` and `,..`, and decoded back when matching.
  Previously they produced URLs that collapsed into other routes, resolved as
  dot-segments, or, when leading, became protocol-relative URLs like `//host`. A
  literal `,` is still encoded as `%2C`, so no other value can produce these
  tokens.

## 0.1.0

### Minor Changes

- b8969f6: add a router that can be used to dispatch on paths

### Patch Changes

- 951caab: redefine the match result type
- 52d46b8: emit typescript declaration maps
- 24a54dc: renaming path combinators for consistency
- b3468bd: add enumSegment combinator
- 2cf366b: better result type when calling path() on a single string
- 4dfa3a4: add isExactMatch()
- 722c1a2: better tree-shaking
- 77a1fa7: path() with no arguments returns Path<"/", NoData> instead of
  undefined.

## 0.0.1

### Patch Changes

- 7e75bb5: initial release
