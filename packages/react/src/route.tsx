import {
  type DataOf,
  type MatchSuccess,
  type Target,
  router,
} from "@micro-router/core";
import { type ComponentType, type FC, type ReactNode, useMemo } from "react";
import { useLocation, usePathMatch } from "./hooks";
import { isUrl, relevantQuery } from "./target";

/**
 * Generic over the data rather than the path, so that a route for a specific
 * path can still be used where a route for any path is expected.
 *
 * @inline
 */
type MatchProps<D> = {
  /**
   * The data parsed from the path, or `null` if the path has none. For a url, it
   * includes `search`.
   */
  data: D;
  /** Whether the path matched the entire pathname. Always true for `route()`. */
  exact: boolean;
  /** The segments of the pathname after the path. Always empty for `route()`. */
  rest: string[];
};

/** The props that a route's component receives. */
export type RouteProps<P extends Target = Target> = MatchProps<DataOf<P>>;

/**
 * A component that renders the content of a route. It receives `RouteProps`.
 *
 * @inline
 */
type DataComponent<P extends Target> = ComponentType<MatchProps<DataOf<P>>>;

export type RouteComponent<P extends Target = Target> = {
  path: P;
  /**
   * The component to render when the current URL matches the provided path
   */
  Matched: DataComponent<P>;
  exact: boolean;
} & FC;

type BuildRouteOpts<P extends Target> = {
  path: P;
  Matched: DataComponent<P>;
  exact: boolean;
};

/* @__NO_SIDE_EFFECTS__ */
const buildRoute = <P extends Target>({
  path,
  Matched,
  exact,
}: BuildRouteOpts<P>): RouteComponent<P> => {
  const Outer: FC = () => {
    const match = usePathMatch(path, { exact });
    if (!match.ok) return null;
    return <Matched data={match.data} exact={match.exact} rest={match.rest} />;
  };
  Outer.displayName = `${exact ? "Route" : "Match"}: ${path.repr}`;

  const Matcher = Outer as RouteComponent<P>;
  Matcher.path = path;
  Matcher.Matched = Matched;
  Matcher.exact = exact;
  return Matcher;
};

/**
 * Build a route component for a path.
 *
 * The route component will only render `component` when the provided path is
 * an exact match for the current path. `component` receives `RouteProps`: the
 * path's data, and the details of the match. It can be any kind of component,
 * including one made with `lazy()` or `memo()`.
 *
 * To decide between a list of route or match components, use `routeSwitch`.
 */
/* @__NO_SIDE_EFFECTS__ */
export const route = <P extends Target>(
  path: P,
  component: DataComponent<P>,
): RouteComponent<P> => buildRoute({ path, Matched: component, exact: true });

/**
 * Build a match component for a path.
 *
 * The match component will only render `component` when the provided path
 * matches the current URL, regardless of whether it's an exact match.
 * `component` receives `RouteProps`: the path's data, and the details of the
 * match, including the `rest` of the pathname. It can be any kind of
 * component, including one made with `lazy()` or `memo()`.
 *
 * To decide between a list of route or match components, use `routeSwitch`.
 */
/* @__NO_SIDE_EFFECTS__ */
export const match = <P extends Target>(
  path: P,
  component: DataComponent<P>,
): RouteComponent<P> => buildRoute({ path, Matched: component, exact: false });

/** The route that a `routeSwitch` chose, and how its path matched. */
type Selected = { route: RouteComponent; match: MatchSuccess };

/** @inline */
export type RouteSwitchOpts = {
  routes: RouteComponent[];
  fallback?: ReactNode;
};
/**
 * Construct a component that selects and renders the best matching route from a
 * list of Route or Match components.
 *
 * Unlike rendering multiple Match components that would each independently
 * check if they match, `routeSwitch` uses the router to select
 * the single best match based on specificity and path depth. This ensures only
 * one route component is rendered at a time.
 *
 * @returns A React component that renders its best matching route
 *
 * @example
 * ```tsx
 * const HomeRoute = route(path("/"), () => <h1>Home</h1>);
 * const AboutRoute = route(path("/about"), () => <h1>About</h1>);
 * const NotFound = () => <h1>404 Not Found</h1>;
 *
 * const AppRoutes = routeSwitch({
 *   routes: [HomeRoute, AboutRoute],
 *   fallback: <NotFound />
 * });
 *
 * function App() {
 *   return (
 *     <NavigatorProvider>
 *       <AppRoutes />
 *     </NavigatorProvider>
 *   );
 * }
 * ```
 */
/* @__NO_SIDE_EFFECTS__ */
export const routeSwitch = ({ routes, fallback }: RouteSwitchOpts): FC => {
  const matcher = router<Selected>();
  for (const route of routes) {
    // only the path takes part in choosing a route
    const path = isUrl(route.path) ? route.path.path : route.path;
    const select = (match: MatchSuccess): Selected => ({ route, match });
    if (route.exact) {
      matcher.on(path, select);
    } else {
      matcher.onPrefix(path, select);
    }
  }

  const RouteSwitch: FC = () => {
    const { pathname, search } = useLocation();
    const selected = useMemo(() => matcher.dispatch(pathname), [pathname]);
    const target = selected?.route.path;
    const query =
      target && isUrl(target) ? relevantQuery(target.search, search) : "";
    return useMemo(() => {
      if (!selected) return fallback;
      const { path, Matched } = selected.route;
      const { data, exact, rest } = selected.match;
      const allData: unknown = isUrl(path)
        ? { ...data, search: path.search.parse(query) as unknown }
        : data;
      return <Matched data={allData} exact={exact} rest={rest} />;
    }, [selected, query]);
  };
  RouteSwitch.displayName = `RouteSwitch of ${routes.length.toFixed(0)} routes`;

  return RouteSwitch;
};
