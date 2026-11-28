---
"@micro-router/core": patch
---

Fix quadratic-time backtracking in `number()` when matching long segments of
digits that aren't valid numbers (e.g. `1111…x`), which could be used to burn
CPU on servers.
