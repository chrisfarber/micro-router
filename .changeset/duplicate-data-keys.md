---
"@micro-router/core": minor
---

Using the data of a path that stores two values under the same key, like
`path(string("id"), string("id"))`, is now a type error that names the key.
Previously one value silently replaced the other.
