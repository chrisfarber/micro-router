---
"@micro-router/core": patch
---

`path.match()` is faster, particularly in Fastly Compute. It also returns `null`
as the data of a path whose segments don't produce any, like the router does,
rather than `{}`.
