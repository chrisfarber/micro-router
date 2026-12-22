---
"@micro-router/core": minor
"@micro-router/react": minor
---

Add typed search params. `search()` defines a set of params, `withDefault()` and
`many()` describe how they're read, and `url()` adds them to a path. `<Link>`,
`route()`, `match()`, `routeSwitch()`, `usePathMatch()` and the navigator accept
urls as well as paths, and `useSearch()` reads params in any component.

Also add the `matchString` and `matchEnum()` codecs.
