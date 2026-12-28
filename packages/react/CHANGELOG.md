# @micro-router/react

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

- 0d39332: Breaking: `start()` and `stop()` have been removed from `INavigator`
  and `Navigator`. A navigator now observes its history while anything is
  listening to it, and stops when the last listener does, so
  `<NavigatorProvider>` no longer manages it, and a navigator can be shared
  between providers or used outside of react. While nothing is listening,
  `navigator.location` reads the history directly.

  `BrowserHistory` navigates natively when only the hash changes, so links and
  pushes to `#section` scroll to the target, update `:target`, and fire
  `hashchange`; going to the hash you're already on scrolls to it again without
  adding an entry. Like `pushState`, these aren't reported to `observe()`, which
  reports only the changes a history didn't make itself. `MemoryHistory`
  resolves relative paths against the current location, like a browser, and
  notifies its observers on `go()`. `Navigator.go()` no longer notifies
  listeners before the history has actually moved, and the navigator no longer
  notifies when the location didn't change. `push()` resolves its target before
  skipping duplicates, so relative or unnormalized URLs for the current location
  no longer add entries.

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

- 22c7aa7: `MemoryHistory` now behaves like a browser after going back: pushing
  discards the forward entries, and replacing changes the current entry instead
  of the last one. `INavigator` now includes `listen()`, which `useLocation()`
  already required, so custom navigators must implement it.
- 6d640a7: `useLocation()` no longer resubscribes to the navigator on every
  render.
- dcdaf92: Route components and `usePathMatch()` now keep the same `data` object
  when only the search or hash changes, and `routeSwitch()` no longer rebuilds
  it when its parent re-renders. Effects that depend on `data`, and `memo()`
  route components, no longer rerun for those changes.
- Updated dependencies [8829b75]
- Updated dependencies [f829986]
- Updated dependencies [7ca6262]
- Updated dependencies [7ca6262]
- Updated dependencies [7ca6262]
- Updated dependencies [22c7aa7]
- Updated dependencies [0d39332]
- Updated dependencies [a7c56c4]
- Updated dependencies [7ca6262]
- Updated dependencies [1390299]
- Updated dependencies [56363d4]
  - @micro-router/core@0.2.0
  - @micro-router/history@0.2.0

## 0.1.0

### Minor Changes

- 4dfa3a4: <Link> allows path data to be specified as inline props when there is
  no conflict with its own props.

### Patch Changes

- 52d46b8: emit typescript declaration maps
- 4dfa3a4: NavigatorProvider no longer requires a history
- Updated dependencies
  - @micro-router/core@0.1.0
  - @micro-router/history@0.1.0

## 0.0.1

### Patch Changes

- 7e75bb5: initial release
- Updated dependencies [7e75bb5]
  - @micro-router/history@0.0.1
  - @micro-router/core@0.0.1
