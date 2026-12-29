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
  #window: Window;

  /**
   * Set while we navigate to a hash ourselves. The browser fires `popstate`
   * for it synchronously, and we don't report our own navigations.
   */
  #navigating = false;

  constructor(opts?: BrowserHistoryOpts) {
    this.#window = opts?.window ?? window;
  }

  #currentLocation(): Location {
    const { pathname, hash, search } = this.#window.location;
    const state: unknown = this.#window.history.state;
    return { pathname, hash, search, state };
  }

  /**
   * If the target is the current page with a hash, return the resolved URL
   * as a string.
   */
  #isHashOfCurrentPage(target: string): string | null {
    const here = this.#window.location;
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
   */
  #goToHash(url: string, state: unknown): void {
    this.#window.location.replace(url);
    if (state !== null) this.#window.history.replaceState(state, "", url);
  }

  get location(): Location {
    return this.#currentLocation();
  }

  get length(): number {
    return this.#window.history.length;
  }

  get scrollRestoration(): ScrollRestoration {
    return this.#window.history.scrollRestoration;
  }

  set scrollRestoration(value: ScrollRestoration) {
    this.#window.history.scrollRestoration = value;
  }

  go(delta?: number): void {
    this.#window.history.go(delta);
  }

  back(): void {
    this.#window.history.back();
  }

  forward(): void {
    this.#window.history.forward();
  }

  push(pathOrLoc: string | LocationInput, state?: unknown): void {
    const target = path(pathOrLoc);
    const nextState = resolveState(pathOrLoc, state);
    const url = this.#isHashOfCurrentPage(target);
    if (url) {
      this.#navigate(() => {
        const { history, location } = this.#window;
        // `assign()` replaces the entry when the URL is the current one, which
        // would lose that entry's state.
        const losesState = url === location.href && history.state !== null;
        if (nextState === null && !losesState) {
          location.assign(url);
          return;
        }
        // first, because it throws if the state can't be cloned
        history.pushState(nextState, "", url);
        this.#goToHash(url, nextState);
      });
    } else {
      this.#window.history.pushState(nextState, "", target);
    }
  }

  replace(pathOrLoc: string | LocationInput, state?: unknown): void {
    const target = path(pathOrLoc);
    const nextState = resolveState(pathOrLoc, state);
    const url = this.#isHashOfCurrentPage(target);
    if (url) {
      this.#navigate(() => {
        if (nextState !== null) {
          // first, because it throws if the state can't be cloned
          this.#window.history.replaceState(nextState, "", url);
        }
        this.#goToHash(url, nextState);
      });
    } else {
      this.#window.history.replaceState(nextState, "", target);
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
    this.#window.addEventListener("popstate", popstate);
    return () => {
      this.#window.removeEventListener("popstate", popstate);
    };
  }
}
