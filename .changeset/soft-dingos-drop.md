---
"@micro-router/history": patch
"@micro-router/react": patch
---

Support history state, expose `length`, `scrollRestoration`, `back()`, `forward()`, and optional `origin`, and allow injecting a `window` into `BrowserHistory` and `<NavigatorProvider>`.

Breaking for custom implementations: `Location` now requires `state`, and `History` and `INavigator` now require `length`, `scrollRestoration`, `back()`, and `forward()`.
