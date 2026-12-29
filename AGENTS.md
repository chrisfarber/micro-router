# micro-router

**micro-router** is a router that leverage's TypeScript's type system to provide
safe routing.

Its public npm packages are:

- `@micro-router/core` - Core library for defining paths and building routers
  (no dependencies)
- `@micro-router/history` - Browser history API abstraction (no dependencies)
- `@micro-router/react` - React router implementation (depends on core +
  history)

There is also a react-based playground app, `@micro-router/playground`. This is
where we have a collection of playwright tests for exercising the router in a
real browser.

## Tools

This project uses pnpm with workspaces. Root scripts run `pnpm build` first when
a task depends on built workspace packages.
