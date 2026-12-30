export interface Location {
  readonly pathname: string;
  readonly hash: string;
  readonly search: string;
  readonly state: unknown;
}

/**
 * A location passed to `History.push()` or `History.replace()`. `state` may be
 * omitted (or passed as the second argument instead).
 */
export type LocationInput = Omit<Location, "state"> & {
  readonly state?: unknown;
};

/**
 * The History interface abstracts away all necessary interface with the browser. It is **not**
 * meant to be use directly. Instead, use the navigator.
 */
export interface History {
  get location(): Location;
  get length(): number;
  readonly origin?: string;
  scrollRestoration: ScrollRestoration;
  /**
   * Subscribe to location changes that this history didn't make: `go()`,
   * `back()`, `forward()`, and the user's own navigation, like the back
   * button. Changes made by `push()` and `replace()` are not reported. Returns
   * a cancel fn that can be invoked to stop observing.
   */
  observe(handler: (location: Location) => void): () => void;

  go(delta?: number): void;
  back(): void;
  forward(): void;
  replace(pathOrLocation: string | LocationInput, state?: unknown): void;
  push(pathOrLocation: string | LocationInput, state?: unknown): void;
}
