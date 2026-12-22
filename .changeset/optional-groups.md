---
"@micro-router/core": minor
"@micro-router/react": minor
---

Add `optional()`, for groups of segments that a path can match with or without.
The data that a group captures is nested under its key. When all of a path's
data is optional, it can be omitted from `make()`, `<Link>`, and the navigator's
`push()` and `replace()`.

Breaking: `Path` no longer has `segments` or `captures`. It has `parts`, which
includes groups, and `variants`, which has the segments and captures of each
combination of groups. Segments no longer have `optional`.
