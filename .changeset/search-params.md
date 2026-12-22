---
"@micro-router/core": minor
"@micro-router/react": minor
---

Add typed search params. `search()` defines a set of params, and `withDefault()`
and `many()` describe how they're read. Pass a search as the last argument to
`path()` to add it to the path. Its data is nested under `search`, in matches,
routers, routes, links and the navigator. Paths don't get the search params of
the paths they're composed from. `useSearch()` reads params in any component.

`path.match()` and `router.dispatch()` now accept a query string and hash after
the pathname. Previously they were treated as part of the last segment.

Also add the `matchString` and `matchEnum()` codecs.
