---
"@micro-router/core": patch
---

Case-insensitive matching no longer depends on the runtime's locale. This also
fixes a crash in Fastly Compute after a few matches of a `textEnum()`.
