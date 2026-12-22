---
"@micro-router/core": patch
---

`make()` no longer lets data change the structure of a URL. Data values that
percent-encoding can't make safe as a path segment (`""`, `.` and `..`) are now
written as `,`, `,.` and `,..`, and decoded back when matching. Previously they
produced URLs that collapsed into other routes, resolved as dot-segments, or,
when leading, became protocol-relative URLs like `//host`. A literal `,` is
still encoded as `%2C`, so no other value can produce these tokens.
