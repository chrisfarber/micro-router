import type { Location } from "@micro-router/history";

/** Like `new URL()`, but returns `null` if the URL isn't valid. */
export const parseUrl = (url: string, base?: string | URL): URL | null => {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
};

/**
 * Whether `url` and `base` share an origin. For opaque origins (such as custom
 * schemes like `capacitor://localhost`, where `URL.origin` is `"null"`), also
 * compare `protocol` and `host` so `capacitor://localhost`, `capacitor://other`,
 * and `mailto:` are not treated as the same origin.
 */
export const sameOrigin = (url: URL, base: URL): boolean => {
  if (url.origin !== base.origin) return false;
  if (url.origin === "null") {
    return url.protocol === base.protocol && url.host === base.host;
  }
  return true;
};

/**
 * Build a `URL` for `loc` under `origin`. Returns `null` if `origin` is missing
 * or cannot be parsed (e.g. an opaque `"null"` origin), unless `fallbackOrigin`
 * is provided.
 */
export function locationUrl(
  origin: string | undefined,
  loc: Location,
  fallbackOrigin: string,
): URL;
export function locationUrl(
  origin: string | undefined,
  loc: Location,
): URL | null;
export function locationUrl(
  origin: string | undefined,
  loc: Location,
  fallbackOrigin?: string,
): URL | null {
  const base =
    (origin ? parseUrl(origin) : null) ??
    (fallbackOrigin ? new URL(fallbackOrigin) : null);
  if (!base) return null;
  // assigned, because `new URL()` would read a pathname like "//foo" as a host
  base.pathname = loc.pathname;
  base.search = loc.search;
  base.hash = loc.hash;
  return base;
}
