import type { History, Location, LocationInput } from "../types";

const DEFAULT_LOCATION: Location = {
  pathname: "/",
  hash: "",
  search: "",
  state: null,
};

/** Like a browser, a relative path is resolved against the current location. */
const parsePath = (path: string, from: Location): Omit<Location, "state"> => {
  const base = new URL("http://base");
  // assigned, because `new URL()` would read a pathname like "//foo" as a host
  base.pathname = from.pathname;
  base.search = from.search;
  base.hash = from.hash;
  const url = new URL(path, base);
  return {
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
  };
};

const resolveState = (
  pathOrLoc: string | LocationInput,
  state: unknown,
): unknown => {
  if (state !== undefined) return structuredClone(state);
  if (typeof pathOrLoc !== "string" && pathOrLoc.state !== undefined) {
    return structuredClone(pathOrLoc.state);
  }
  return null;
};

const parsePathOrLoc = (
  pathOrLoc: string | LocationInput,
  from: Location,
  state: unknown,
): Location => {
  const nextState = resolveState(pathOrLoc, state);
  if (typeof pathOrLoc === "string") {
    return { ...parsePath(pathOrLoc, from), state: nextState };
  }
  return {
    pathname: pathOrLoc.pathname,
    search: pathOrLoc.search,
    hash: pathOrLoc.hash,
    state: nextState,
  };
};

export class MemoryHistory implements History {
  history: Location[] = [DEFAULT_LOCATION];
  index = 0;
  scrollRestoration: ScrollRestoration = "auto";

  get location(): Location {
    return this.history[this.index] ?? DEFAULT_LOCATION;
  }

  get length(): number {
    return this.history.length;
  }

  private observers = new Set<(location: Location) => void>();

  /**
   * Like a browser, observers are notified when `go()` changes the location,
   * but not on `push()` or `replace()`. Unlike a browser, this is synchronous.
   */
  go(delta = 0): void {
    const desired = this.index + delta;
    const index = Math.max(0, Math.min(this.history.length - 1, desired));
    if (index === this.index) return;
    this.index = index;
    const { location } = this;
    this.observers.forEach(o => {
      o(location);
    });
  }

  back(): void {
    this.go(-1);
  }

  forward(): void {
    this.go(1);
  }

  push(pathOrLoc: string | LocationInput, state?: unknown): void {
    // first, because it throws if the path is invalid or the state can't be cloned
    const location = parsePathOrLoc(pathOrLoc, this.location, state);
    this.history.splice(this.index + 1);
    this.history.push(location);
    this.index = this.history.length - 1;
  }

  replace(pathOrLoc: string | LocationInput, state?: unknown): void {
    this.history[this.index] = parsePathOrLoc(pathOrLoc, this.location, state);
  }

  observe(handler: (location: Location) => void): () => void {
    const observer = (l: Location) => {
      handler(l);
    };
    this.observers.add(observer);
    return () => {
      this.observers.delete(observer);
    };
  }
}
