import type { History, Location, LocationInput } from "../types";

export interface BrowserHistoryOpts {
  /**
   * The `Window` instance to use for `location`, `history`, and `popstate`
   * events. Defaults to the global `window`.
   */
  window?: Window;
}

const pathFromLoc = (loc: LocationInput): string => {
  return `${loc.pathname}${loc.search}${loc.hash}`;
};

const path = (loc: string | LocationInput): string =>
  typeof loc === "string" ? loc : pathFromLoc(loc);

const resolveState = (
  pathOrLoc: string | LocationInput,
  state: unknown,
): unknown => {
  if (state !== undefined) return state;
  if (typeof pathOrLoc !== "string" && pathOrLoc.state !== undefined) {
    return pathOrLoc.state;
  }
  return null;
};

export class BrowserHistory implements History {
  #window: Window | undefined;

  /**
   * Set while we navigate to a hash ourselves. The browser fires `popstate`
   * for it synchronously, and we don't report our own navigations.
   */
  #navigating = false;

  constructor(opts?: BrowserHistoryOpts) {
    this.#window = opts?.window;
  }

  get #win(): Window {
    return this.#window ?? window;
  }

  #currentLocation(): Location {
    const { pathname, hash, search } = this.#win.location;
    const state: unknown = this.#win.history.state;
    return { pathname, hash, search, state };
  }

  /**
   * If the target is the current page with a hash, return the resolved URL
   * as a string.
   */
  #isHashOfCurrentPage(target: string): string | null {
    const here = this.#win.location;
    const url = new URL(target, here.href);
    const same =
      url.origin === here.origin &&
      url.pathname === here.pathname &&
      url.search === here.search;
    return same && url.hash !== "" ? url.href : null;
  }

  #navigate(go: () => void): void {
    this.#navigating = true;
    try {
      go();
    } finally {
      this.#navigating = false;
    }
  }

  /**
   * Have the browser scroll to the hash and update `:target`, without adding
   * an entry. That clears the entry's state, so it's set again afterwards.
   * Other `popstate` observers on the same window will briefly see
   * `state: null` during stateful hash navigation before `replaceState` runs.
   */
  #goToHash(url: string, state: unknown): void {
    this.#win.location.replace(url);
    if (state !== null || this.#win.history.state !== null) {
      this.#win.history.replaceState(state, "", url);
    }
  }

  get location(): Location {
    return this.#currentLocation();
  }

  get length(): number {
    return this.#win.history.length;
  }

  get origin(): string {
    return this.#win.location.origin;
  }

  get scrollRestoration(): ScrollRestoration {
    return this.#win.history.scrollRestoration;
  }

  set scrollRestoration(value: ScrollRestoration) {
    this.#win.history.scrollRestoration = value;
  }

  go(delta?: number): void {
    this.#win.history.go(delta);
  }

  back(): void {
    this.#win.history.back();
  }

  forward(): void {
    this.#win.history.forward();
  }

  push(pathOrLoc: string | LocationInput, state?: unknown): void {
    const target = path(pathOrLoc);
    const nextState = resolveState(pathOrLoc, state);
    const url = this.#isHashOfCurrentPage(target);
    if (url) {
      this.#navigate(() => {
        const { history, location } = this.#win;
        const sameUrl = url === location.href;
        // `assign()` replaces the entry when the URL is the current one, which
        // would lose that entry's state.
        const losesState = sameUrl && history.state !== null;
        if (nextState === null && !losesState) {
          location.assign(url);
          return;
        }
        // Commit state against the current URL first so:
        // - an entry is pushed even during page load (when assign() replaces)
        // - rejected state (uncloneable or oversized) throws before navigating
        // - #goToHash still sees a URL change and fires hashchange
        // - getters on nextState are only read once
        history.pushState(nextState, "", location.href);
        this.#goToHash(url, history.state);
      });
    } else {
      this.#win.history.pushState(nextState, "", target);
    }
  }

  replace(pathOrLoc: string | LocationInput, state?: unknown): void {
    const target = path(pathOrLoc);
    const nextState = resolveState(pathOrLoc, state);
    const url = this.#isHashOfCurrentPage(target);
    if (url) {
      this.#navigate(() => {
        const { history, location } = this.#win;
        if (nextState !== null) {
          // Commit state against the current URL first so rejected state throws
          // before navigating, hashchange still fires, and getters run once.
          history.replaceState(nextState, "", location.href);
        }
        this.#goToHash(url, nextState === null ? null : history.state);
      });
    } else {
      this.#win.history.replaceState(nextState, "", target);
    }
  }

  observe(handler: (location: Location) => void): () => void {
    const notify = () => {
      handler(this.#currentLocation());
    };
    const popstate = () => {
      if (this.#navigating) return;
      notify();
    };
    this.#win.addEventListener("popstate", popstate);
    return () => {
      this.#win.removeEventListener("popstate", popstate);
    };
  }
}
