import type { ConstPath, InputOfPath, Path } from "@micro-router/core";
import type { History, Location } from "@micro-router/history";

/** @inline */
type Listener = (l: Location) => void;
/** @inline */
type StopListening = () => void;

export interface NavigateOpts {
  /** History state to associate with the navigation entry. */
  state?: unknown;
}

/** @inline */
type NavigateArgs<Data> =
  Record<never, never> extends Data
    ? [data?: Data, opts?: NavigateOpts]
    : [data: Data, opts?: NavigateOpts];

export interface INavigator {
  /**
   * The current location. The same object is returned until the location
   * changes, so that it can be used as a snapshot.
   */
  get location(): Location;

  /** The number of entries in the session history. */
  get length(): number;

  /** Controls whether the browser restores scroll position on navigation. */
  scrollRestoration: ScrollRestoration;

  /**
   * Subscribe to location changes. Returns a function that stops listening.
   */
  listen(listener: Listener): StopListening;

  go(delta?: number): void;
  back(): void;
  forward(): void;

  push(path: string | ConstPath, opts?: NavigateOpts): void;
  push<P extends Path>(path: P, ...args: NavigateArgs<InputOfPath<P>>): void;

  replace(path: string | ConstPath, opts?: NavigateOpts): void;
  replace<P extends Path>(path: P, ...args: NavigateArgs<InputOfPath<P>>): void;
}

const locationString = (l: Location): string => l.pathname + l.search + l.hash;

const isConstPath = (path: Path): boolean =>
  path.search === null && path.parts.every(p => p.type === "text");

const resolveNavigateArgs = (
  path: string | Path,
  arg1?: unknown,
  arg2?: NavigateOpts,
): { target: string; state: unknown } => {
  if (typeof path === "string") {
    return { target: path, state: (arg1 as NavigateOpts | undefined)?.state };
  }
  if (isConstPath(path)) {
    const opts = (arg1 as NavigateOpts | undefined) ?? arg2;
    return { target: path.make({}), state: opts?.state };
  }
  return {
    target: path.make(arg1 ?? {}),
    state: arg2?.state,
  };
};

/**
 * Navigates a `History`, and tells listeners when the location changes.
 *
 * The navigator observes its history only while something is listening, so
 * that once every listener has stopped, nothing holds on to the navigator.
 */
export class Navigator implements INavigator {
  constructor(private history: History) {
    this._location = Object.freeze(history.location);
  }

  private _location: Location;
  private listeners = new Set<Listener>();
  private _unobserve: (() => void) | null = null;

  get location(): Location {
    // Nothing tells us about changes while nobody is listening, so check.
    if (!this._unobserve) this._observe(this.history.location);
    return this._location;
  }

  get length(): number {
    return this.history.length;
  }

  get scrollRestoration(): ScrollRestoration {
    return this.history.scrollRestoration;
  }

  set scrollRestoration(value: ScrollRestoration) {
    this.history.scrollRestoration = value;
  }

  listen(f: Listener): StopListening {
    // wrap, so that listening twice with the same function is two listeners
    const listener: Listener = l => {
      f(l);
    };
    this.listeners.add(listener);
    if (!this._unobserve) {
      this._unobserve = this.history.observe(l => {
        this._observe(l);
      });
      // the history may have changed while nobody was listening
      this._observe(this.history.location);
    }
    return () => {
      if (!this.listeners.delete(listener)) return;
      if (this.listeners.size === 0) {
        this._unobserve?.();
        this._unobserve = null;
      }
    };
  }

  /**
   * Like `history.go()`. The location changes when the history reports it,
   * which in a browser is asynchronous.
   */
  go(delta?: number): void {
    this.history.go(delta);
  }

  back(): void {
    this.history.back();
  }

  forward(): void {
    this.history.forward();
  }

  push(path: string | ConstPath, opts?: NavigateOpts): void;
  push<P extends Path>(path: P, ...args: NavigateArgs<InputOfPath<P>>): void;
  push(path: string | Path, arg1?: unknown, arg2?: NavigateOpts): void {
    const { target, state } = resolveNavigateArgs(path, arg1, arg2);
    const nextState = state === undefined ? null : state;
    if (
      this.isCurrentLocation(target) &&
      Object.is(nextState, this._location.state)
    ) {
      // Going to the hash you're on doesn't add an entry, but a browser
      // history still scrolls to it again.
      if (new URL(target, "http://base").hash !== "") {
        this.history.replace(target, nextState);
        this.updateAndNotify();
      }
      return;
    }
    this.history.push(target, nextState);
    this.updateAndNotify();
  }

  private currentLocationString(): string {
    return locationString(this._location);
  }

  /** Whether `target`, resolved against the current location, is the same. */
  private isCurrentLocation(target: string): boolean {
    const base = new URL("http://base");
    // assigned, because `new URL()` would read a pathname like "//foo" as a host
    base.pathname = this._location.pathname;
    base.search = this._location.search;
    base.hash = this._location.hash;
    const url = new URL(target, base);
    return (
      url.origin === base.origin &&
      url.pathname + url.search + url.hash === this.currentLocationString()
    );
  }

  replace(path: string | ConstPath, opts?: NavigateOpts): void;
  replace<P extends Path>(path: P, ...args: NavigateArgs<InputOfPath<P>>): void;
  replace(path: string | Path, arg1?: unknown, arg2?: NavigateOpts): void {
    const { target, state } = resolveNavigateArgs(path, arg1, arg2);
    this.history.replace(target, state === undefined ? null : state);
    this.updateAndNotify();
  }

  private notify() {
    this.listeners.forEach(l => {
      l(this._location);
    });
  }

  private updateAndNotify() {
    this._observe(this.history.location);
  }

  /**
   * Adopt `l` as the location, and notify listeners if it changed. An
   * unchanged location keeps the same object, so that it's a stable snapshot.
   */
  private _observe(l: Location) {
    if (
      locationString(l) === this.currentLocationString() &&
      Object.is(l.state, this._location.state)
    ) {
      return;
    }
    this._location = Object.freeze(l);
    this.notify();
  }
}
