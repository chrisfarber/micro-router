# micro-router

A small, TypeScript-first routing library that allows you to define the paths of
your application as values. These values allow you to type-safely parse data
from and construct path strings.

You can use this router in any JS runtime, and React bindings are available for
building web apps.

## Why?

Other JavaScript routers have you define your paths as strings, such as
`"/documents/:documentId"`. Generally speaking, this works.

But it's not without some downsides:

- It's error prone. You end up scattering strings and string constructors around
  your codebase.
- It's tedious. The code that would like to link to a path ends up needing to
  know how to construct its string representation and safely embed data into it.
- Routes must manually parse their data. If your path params include numbers,
  UUIDs, dates, or other non-string data, your component is left to handle
  parsing and validating on its own. This happens _after_ the routing decisions
  have been made, so there's no easy way to backtrack and try a different route
  if your data fails to validate.
- It's another mini language to learn. Simple string params are easy, but syntax
  gets more complicated once you want to do things like introduce regexps.

`micro-router` intentionally takes a different approach, and asks the questions:

- What if you could represent your application's paths as _values_ that
  encapsulate strong type information along with the functionality to
  bidirectionally convert between the path's string representation and the data
  that can be parsed from it?
- What if everything else was essentially react-router v5?
- What if we had no external dependencies? (excepting, optionally, react)

These path values could then be composed to establish the relationship between
paths and their nested paths, and, even more importantly, can be woven
throughout your application to ensure type-safety when rendering links to other
paths. All while isolating your components from the concerns of how to parse and
construct these URL strings.

## Installation

```bash
pnpm add @micro-router/core @micro-router/history @micro-router/react
```

or,

```bash
npm install @micro-router/core @micro-router/history @micro-router/react
```

The `@micro-router/core` package can be used standalone if you don't need React
integration.

## By Example

The `@micro-router/core` package has zero dependencies and contains a DSL for
defining paths. It's agnostic of any framework — or even whether it's running in
the browser or elsewhere:

```ts
import { path, string, number } from "@micro-router/core";

export const ServicesPath = path("services");
export const ServicePath = path(ServicesPath, string("serviceId"));
export const ServiceVersionPath = path(
  ServicePath,
  "version",
  number("version"),
);

ServicePath.match("/services/abcd");
// => { ok: true, data: { serviceId: "abcd" }, ... }

ServiceVersionPath.make({ serviceId: "my-service", version: 101 });
// => "/services/my-service/version/101"

ServiceVersionPath.make({ version: 101 });
// => Type error! `serviceId` is required
```

In addition to `string` and `number`, the core package provides `textEnum` for
matching against a fixed set of options, `regexp` for custom patterns, and
`dataSegment()` for arbitrary parsing logic.

#### Optional groups

Part of a path can be optional. Give the group a key, followed by the text and
segments in it:

```ts
import { optional, path, textEnum } from "@micro-router/core";

const locale = textEnum({ key: "lang", options: ["en", "fr"] });
const DocsPath = path(
  optional("locale", locale),
  "docs",
  optional("print", "print"),
);

DocsPath.match("/fr/docs").data;
// => { locale: { lang: "fr" } }
DocsPath.match("/docs/print").data;
// => { print: true }
DocsPath.match("/docs").data;
// => {}

DocsPath.make({ locale: { lang: "en" }, print: true });
// => "/en/docs/print"
DocsPath.make();
// => "/docs"
```

Either all of a group is present, or none of it is. Its data is nested under its
key, or is `true` if the group captures no data. A group that isn't present has
no key in the data.

If a URL could match a path in more than one way, the match that consumes the
most of it wins, then the one with the fewest dynamic captures, then the one
with the most text, and finally the one with the earliest group. So avoid
putting groups next to each other when they could match the same text: a URL
made for one could be matched as the other.

Groups are meant for parts that vary independently of each other. When one part
only makes sense after another, compose separate paths instead:

```ts
import { number, path } from "@micro-router/core";

const YearPath = path("archive", number("year"));
const MonthPath = path(YearPath, number("month"));
```

Each group doubles the number of combinations a path can match, so use only a
few in one path.

One nice thing about routing with strings is that it's not ambiguous; when
you're reading code that links to a route, you'll see (at least partially)
reified path strings.

Therefore, micro-router's DSL also preserves this context by rolling a
human-readable representation into the type system itself. Whenever you hover
over a Path, you will see this representation along with the type of its data.

```ts
// hover your mouse cursor over any reference to this:
ServiceVersionPath;
// and TypeScript will show you:
const ServiceVersionPath: Path<
  "/services/:serviceId/version/:version[number]",
  {
    serviceId: string;
    version: number;
  }
>;
```

The core module also provides a flexible, general-purpose router DSL. Routers
can be used for either computing values and/or for side-effects, depending on
your needs.

Consider this example:

```ts
import { router, path, textEnum } from "@micro-router/core";

const ConfigFrontend = path(
  "config",
  textEnum({ key: "ver", options: ["v1", "v2"] }),
);
const AccountFrontend = path("account");
const BillingFrontend = path("account/billing");

type Application = "config" | "new-config" | "account" | "billing";
const knownApplications = router<Application>()
  .onPrefix(ConfigFrontend, ({ data }) =>
    data.ver === "v2" ? "new-config" : "config",
  )
  .onPrefix(AccountFrontend, () => "account")
  .onPrefix(BillingFrontend, () => "billing");

knownApplications.dispatch("/account/billing");
// => "billing"

knownApplications.dispatch("/account");
// => "account"

knownApplications.dispatch("/config/v1/anywhere");
// => "config"

knownApplications.dispatch("/somewhere/else");
// => null
```

Routers will choose the best matching path using this logic:

1. The path that consumes the most segments of the string being dispatched will
   be selected.
2. Exact matches (`router.on()`) are preferred over prefix matches
   (`router.onPrefix()`).
3. If there are still multiple candidates, the one with fewest dynamic captures
   is preferred. E.g., `path("users/list")` wins over
   `path("users", string("userId"))`.

Internally, the router builds a segment-based trie data structure as you add
paths. Dispatch is therefore relatively performant, comparable to Hono's
TrieRouter.

## Using from React

Browser- and React-specific functionality is implemented in
`@micro-router/history` and `@micro-router/react`. Aside from the `react`
package's peer dependency on React, there are no external dependencies. To set
up, make sure that you have a `<NavigatorProvider>` alongside your other
application-level contexts.

### Linking

Rendering links to a path is done with full type-safety:

```tsx
import { Link } from "@micro-router/react";

/* ServicesPath has no data, so you aren't expected or allowed to provide any */
<Link to={ServicesPath}>View Services</Link>;

/* ServicePath needs a serviceId, which goes in the data prop: */
<Link to={ServicePath} data={{ serviceId: "123" }}>
  Service 123
</Link>;
```

Because we're extracting type information out of the path itself, it's not
possible to misspell or forget any of a path's data. `data` can only be left out
if the path has none, or if all of it is optional. `<Link>` also accepts any of
the attributes of an `<a>`, except for `href`, and a `replace` prop to replace
the current history entry instead of adding one. Clicks that the browser should
handle itself, like links to another site, links with a `target` or `download`,
and clicks with a modifier key held, are left alone.

A link to the current page gets `aria-current="page"`, which screen readers
announce, and which can be used to style the link. Only an exact match of the
pathname counts. To mark a link some other way, for example a "Docs" link while
the user is in any page of the docs, pass `aria-current` yourself, and it's used
instead.

### Routing

As for actually defining routes, there are three primary functions: `match()`,
`route()`, and `routeSwitch()`.

Both `match()` and `route()` do almost exactly the same thing: they define a
React component that will render its children only when the current URL matches
the provided path. The only difference is that `route()` will only render if the
provided path completely matches the current URL (search params and anchors
don't affect whether it matches).

```tsx
import { match, route, routeSwitch } from "@micro-router/react";
import { ServicePath, ServiceVersionPath } from "./paths";

const ServiceRoute = route(ServicePath, ({ data: { serviceId } }) => {
  return <h1>Viewing service {serviceId}</h1>;
});

const ServiceVersionRoute = route(
  ServiceVersionPath,
  ({ data: { serviceId, version } }) => {
    return (
      <h1>
        Viewing version {version} for service {serviceId}
      </h1>
    );
  },
);
```

You can render these components anywhere you'd like, and they will only render
their content when their paths match the current URL.

The component you provide receives the path's data as its `data` prop, or `null`
if the path has none. It also receives `exact`, which says whether the path
matched the entire URL, and `rest`, the segments of the URL that follow the
path, which is useful for `match()` components. `RouteProps<typeof SomePath>`
types these props. The component can be any kind of component, so a route can
load its page lazily, for example:

```tsx
const ServiceRoute = route(
  ServicePath,
  lazy(() => import("./service-page")),
);
```

When building a real application, it's common to have multiple paths that could
match a particular URL. Consider:

```tsx
const ServicesPath = path("services");
const ServiceMapPath = path(ServicesPath, "map");
const ServicePath = path(ServicesPath, string("serviceId"));

const ServiceRoute = route(ServicePath, () => <ServicePage />);
const ServiceMapRoute = route(ServiceMapPath, () => <ServiceMapPage />);
```

When the current URL is `"/services/map"`, both `ServiceMapPath` and
`ServicePath` will match. In this case, we not only want to be sure that only
_one_ page has its content rendered, but also, we'd prefer for the _map_ path to
match.

We can use `routeSwitch()` to handle both of these. It will only render a single
match, using the same logic as the core package's `router()`.

```tsx
const AppRoutes = routeSwitch({
  routes: [
    ServiceRoute,
    ServiceMapRoute,
    // ... other routes
  ],
  fallback: <PageNotFound />,
});

const App = () => {
  return (
    <NavigatorProvider>
      <AppRoutes />
    </NavigatorProvider>
  );
};
```

Even though `ServiceRoute` and `ServiceMapRoute` would both match on
`"/services/map"`, the latter will win because it has fewer dynamic captures.
Note that the order they are specified in the route switch does not matter.

As a final note, it's worth pointing out that the components returned by
`route()` and `match()` will include the path info in the type system. Should
you hover your cursor over `ServiceRoute`, you would see:

```ts
const ServiceRoute: RouteComponent<
  Path<"/services/:serviceId", { serviceId: string }>
>;
```

### Hooks

For programmatic navigation and access to the current location, the react
package provides several hooks:

- `useNavigator()` — returns the navigator, which can be used to call
  `push(path, data)` or `replace(path, data)` for programmatic navigation.
- `useLocation()` — subscribes to location changes and returns the current
  `{ pathname, search, hash }`.
- `useSearch(search)` — returns the data of a set of search params; see below.
- `usePathMatch(path, { exact })` — matches the path against the current
  pathname, and returns the same result as `path.match()`. It can be
  destructured: `const { ok, data, rest } = usePathMatch(path)`, where `ok`
  narrows the other fields.

### Search Params and Hash

Search params are defined separately from paths, with `search()`:

```ts
import {
  many,
  matchNumber,
  matchString,
  search,
  withDefault,
} from "@micro-router/core";

const Paging = search({ page: withDefault(matchNumber, 1) });
const Filters = search(Paging, { q: matchString, tag: many(matchString) });

Filters.parse("?q=cats&page=oops");
// => { page: 1, q: "cats", tag: [] }
Filters.make({ page: 2, tag: ["a", "b"] });
// => "?page=2&tag=a&tag=b"
```

Any codec can be used for a param. Every param is optional: one that's missing
or invalid takes its default, or is left out of the data. Defaults are never
written to a URL.

`useSearch(Filters)` reads them in any component, whichever route is active. It
only re-renders the component when one of those params changes.

To say which params a page has, use `url()` to add them to its path. A url can
be used in place of a path in `<Link>`, `route()`, `match()`, `usePathMatch()`,
and the navigator. Its params are nested under `search`:

```tsx
import { url } from "@micro-router/core";

const ServicesUrl = url(ServicesPath, Filters);

const ServicesRoute = route(ServicesUrl, ({ data: { search } }) => (
  <Link
    to={ServicesUrl}
    data={{ search: { ...search, page: search.page + 1 } }}
  >
    Next page
  </Link>
));
```

- Only the path decides which route matches. The params never do.
- A link to a url is only marked as current if its params are current, too.
- Making a url writes only its own params, so any others are dropped.
- Urls can't be composed into paths, because only you know which params the
  result should keep. Compose the paths, and give the new path its own params:
  `url(path(ServicesPath, string("serviceId")), Paging)`.

The core package's `router()` only takes paths, and dispatches pathnames.

The hash, and the whole query string, are accessible via `useLocation()`. They
can also be passed to `navigator.push()` and `navigator.replace()` as part of
the path string.

## Status

This project is experimental. The core concepts are well-tested and the code is
solid, but it hasn't yet been used in production. The API, particularly the
React package, may see breaking changes, although none are currently planned.

The idea behind micro-router has been kicking around in my mind for a couple of
years. I finally published it because I'm genuinely curious whether others find
this approach to routing compelling, misguided, or somewhere in between.
Feedback, issues, and pull requests are welcome.

## Further reading

Full API documentation is available at
[https://chrisfarber.github.io/micro-router](https://chrisfarber.github.io/micro-router/).

This repository also has an [example app](./packages/playground) that is worth
looking at.
