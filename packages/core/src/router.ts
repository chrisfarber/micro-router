/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Codec } from "./codec";
import type {
  MatchSuccess,
  MatchSuccessForPath,
  Path,
  ValidData,
  Variant,
} from "./definitions";
import {
  decodeDataToken,
  decodePath,
  decodeRest,
  decodeSegment,
} from "./encoding";
import type { DecodeResult } from "./prism";
import { addSearch, pathnameEnd } from "./query";

export type RouteHandler<P extends Path = Path, R = unknown> = (
  result: MatchSuccessForPath<P>,
) => R;

type AnyHandler = (result: any) => unknown;

type DefaultHandler<R> = (input: string) => R;

const exhaustiveDefault: DefaultHandler<any> = (input: string) => {
  throw new Error(`router had no handler matching: "${input}"`);
};

const nullDefault: DefaultHandler<null> = () => null;

type DataChild = { codec: Codec<any>; node: Node };

/** A handler registered for one variant of a path. */
type Route = {
  handler: AnyHandler;
  path: Path;
  /** the variant's index in the path's variants; lower is better */
  rank: number;
  nestData: Variant["nestData"];
};

type Node = {
  /** case-sensitive texts */
  sText: Map<string, Node>;
  /** case insensitive texts */
  text: Map<string, Node>;
  data: DataChild[];
  /** the route that ends at this node */
  route: Route | null;
  /** the prefix route that ends at this node */
  prefix: Route | null;
  captures: number;
};

const emptyNode = (): Node => ({
  sText: new Map(),
  text: new Map(),
  data: [],
  route: null,
  prefix: null,
  captures: 0,
});

const getNode = <K>(map: Map<K, Node>, key: K): Node => {
  let node = map.get(key);
  if (!node) {
    node = emptyNode();
    map.set(key, node);
  }
  return node;
};

const getDataNode = (parent: Node, codec: Codec<any>): Node => {
  const existing = parent.data.find(child => child.codec === codec);
  if (existing) return existing.node;
  const node = emptyNode();
  parent.data.push({ codec, node });
  return node;
};

class RouterBuilder {
  #defaultHandler: DefaultHandler<any> = nullDefault;
  #root: Node = emptyNode();
  /**
   * Routes made only of case-insensitive text, keyed by their lowercased url.
   * `null` when the fast path is disabled.
   */
  #static: Map<string, Route> | null = new Map();

  /**
   * Find the node for `variant`, creating it if needed. Also returns the key for
   * the static fast path, or `null` if the variant can't use it.
   *
   * This _does not_ register a handler; you must do so yourself by mutating
   * the node.
   */
  #lookup(variant: Variant): [Node, string | null] {
    let node: Node = this.#root;
    let captures = 0;
    let staticKey: string | null = "";
    for (const segment of variant.segments) {
      switch (segment.type) {
        case "text": {
          if (segment.caseSensitive) {
            node = getNode(node.sText, segment.text);
            // Once we are concerned with case sensitive routes, we have
            // to disable the static hashmap lookup optimization:
            this.#static = null;
          } else {
            const text = segment.text.toLowerCase();
            node = getNode(node.text, text);
            if (staticKey !== null) staticKey += `/${text}`;
          }
          break;
        }
        case "data": {
          node = getDataNode(node, segment.codec);
          staticKey = null;
          break;
        }
        default:
          segment satisfies never;
      }
      captures += segment.captures;
      node.captures = captures;
    }
    return [node, staticKey];
  }

  on(path: Path, handler: AnyHandler): this {
    path.variants.forEach((variant, rank) => {
      const [node, key] = this.#lookup(variant);
      const route: Route = { handler, path, rank, nestData: variant.nestData };
      node.route ||= route;
      if (this.#static && key !== null) {
        const staticKey = key || "/";
        if (!hasUrlSyntax.test(staticKey) && !this.#static.has(staticKey)) {
          this.#static.set(staticKey, route);
        }
      }
    });
    return this;
  }

  onPrefix(path: Path, handler: AnyHandler): this {
    path.variants.forEach((variant, rank) => {
      const [node] = this.#lookup(variant);
      node.prefix ||= { handler, path, rank, nestData: variant.nestData };
    });
    return this;
  }

  default(handler: DefaultHandler<any>): this {
    this.#defaultHandler = handler;
    return this;
  }

  exhaustive(): this {
    this.#defaultHandler = exhaustiveDefault;
    return this;
  }

  dispatch(input: string): any {
    // Most static routes are found without having to look for a query or escapes
    let route = this.#static && findStatic(this.#static, input);
    if (route) return dispatchStatic(route, input, -1);

    const end = pathnameEnd(input);
    const pathname = end < 0 ? input : input.slice(0, end);
    const encoded = pathname.includes("%");
    const path = encoded ? decodePath(pathname) : pathname;
    if (this.#static && path !== input) {
      route = findStatic(this.#static, path);
      if (route) return dispatchStatic(route, input, end);
    }

    const state = new Dispatcher(path, encoded);
    state.dispatch(this.#root, 0, 0, 0, 0);
    if (state.route) {
      const match = state.match();
      return state.route.handler(
        addSearch(state.route.path, match, input, end),
      );
    }
    return this.#defaultHandler(input);
  }
}

const noData: readonly ValidData[] = [];

/**
 * Text with these characters can't use the static fast path, which looks up
 * input as it is: there, they start a query, a hash or an escape.
 */
const hasUrlSyntax = /[?#%]/;

const findStatic = (
  routes: Map<string, Route>,
  input: string,
): Route | undefined => {
  const len = input.length;
  const trailingSlash = len > 1 && input.charCodeAt(len - 1) === 47; /* / */
  const key = trailingSlash ? input.slice(0, -1) : input;
  return routes.get(key);
};

const dispatchStatic = (route: Route, input: string, end: number): unknown => {
  // only text can be on the fast path, so none of the segments have data
  const data = route.nestData ? route.nestData(noData) : null;
  return route.handler(
    addSearch(
      route.path,
      { ok: true, data, exact: true, rest: [], captures: 0 },
      input,
      end,
    ),
  );
};

// When two routes consume the same input, an exact route beats a prefix route.
const PREFIX = 0;
const EXACT = 1;

class Dispatcher {
  url: string;
  parts: string[];
  encoded: boolean;
  consumed: number;
  kind: number;
  captures: number;
  route: Route | null;
  rest: string[] | null;
  dataStack: ValidData[];
  matchData: ValidData[];

  constructor(url: string, encoded: boolean) {
    this.url = url;
    this.encoded = encoded;
    // slicing strings is surprisingly expensive in Fastly Compute;
    // on the whole, eagerly splitting the entire input string is the
    // best balance of performance
    this.parts = url.split("/");
    this.consumed = 0;
    this.kind = EXACT;
    this.captures = 0;
    this.route = null;
    this.rest = null;
    this.dataStack = [];
    this.matchData = [];
  }

  dispatch(
    node: Node,
    index: number,
    offset: number,
    start: number,
    depth: number,
  ) {
    const parts = this.parts;
    let input = parts[index];
    while (input === "") {
      index += 1;
      offset += 1;
      input = parts[index];
    }

    this.dataStack[depth] = null;
    if (input === undefined) {
      if (node.route) {
        this.consider(node.route, depth, node.captures, start, EXACT, null);
      }
    } else {
      this.descend(node, input, index, offset, depth);
    }
    // Considered after the children, so that a better match that was already
    // found saves decoding the rest.
    if (
      node.prefix &&
      this.isBetter(node.prefix, start, PREFIX, node.captures)
    ) {
      const rest = decodeRest(parts, index, this.encoded);
      if (rest) {
        this.consider(node.prefix, depth, node.captures, start, PREFIX, rest);
      }
    }
  }

  descend(
    node: Node,
    input: string,
    index: number,
    offset: number,
    depth: number,
  ) {
    const end = offset + input.length;
    const next = index + 1;

    const encoded = this.encoded;
    let uriDecoded: string | null | undefined;
    if (node.sText.size > 0) {
      let caseSensitiveChild = node.sText.get(input);
      if (!caseSensitiveChild && encoded && input.includes("%")) {
        uriDecoded ??= decodeSegment(input);
        if (uriDecoded !== null)
          caseSensitiveChild = node.sText.get(uriDecoded);
      }
      if (caseSensitiveChild) {
        this.dispatch(caseSensitiveChild, next, end + 1, end, depth + 1);
      }
    }
    if (node.text.size > 0) {
      let insensitiveChild =
        node.text.get(input) ?? node.text.get(input.toLowerCase());
      if (!insensitiveChild && encoded && input.includes("%")) {
        uriDecoded ??= decodeSegment(input);
        if (uriDecoded !== null)
          insensitiveChild = node.text.get(uriDecoded.toLowerCase());
      }
      if (insensitiveChild) {
        this.dispatch(insensitiveChild, next, end + 1, end, depth + 1);
      }
    }
    const dataChild = node.data;
    if (dataChild.length === 0) return;
    const text =
      decodeDataToken(input) ??
      (encoded ? (uriDecoded ??= decodeSegment(input)) : input);
    if (text === null) return;
    for (let i = 0; i < dataChild.length; i++) {
      const child = dataChild[i];
      if (!child) continue;
      const decoded: DecodeResult<ValidData> = child.codec.decode(text);
      if (decoded.ok) {
        this.dataStack[depth] = decoded.data;
        this.dispatch(child.node, next, end + 1, end, depth + 1);
      }
    }
  }

  /**
   * Whether a match that consumed `len` characters would beat the best match
   * so far: the match that consumed the most input wins, then an exact match
   * beats a prefix route, then the match with fewer captures wins. Between
   * variants of the same path, the path's own order breaks a tie, so that the
   * result doesn't depend on which other routes are in the trie.
   */
  isBetter(route: Route, len: number, kind: number, captures: number): boolean {
    const best = this.route;
    if (!best || len > this.consumed) return true;
    if (len < this.consumed) return false;
    if (kind !== this.kind) return kind > this.kind;
    if (captures !== this.captures) return captures < this.captures;
    return route.path === best.path && route.rank < best.rank;
  }

  consider(
    route: Route,
    depth: number,
    captures: number,
    len: number,
    kind: number,
    rest: string[] | null,
  ) {
    if (!this.isBetter(route, len, kind, captures)) return;
    this.consumed = len;
    this.kind = kind;
    this.captures = captures;
    this.route = route;
    this.rest = rest;
    this.matchData = this.dataStack.slice(0, depth);
  }

  /** The result for the best match. Only valid once `route` is set. */
  match(): MatchSuccess {
    const matchData = this.matchData;
    const nestData = this.route?.nestData;
    let data: ValidData = null;
    if (nestData) {
      data = nestData(matchData);
    } else {
      for (let i = 0; i < matchData.length; i++) {
        const d = matchData[i];
        if (d) data = Object.assign(data ?? {}, d);
      }
    }
    const rest = this.rest ?? [];
    return {
      ok: true,
      data,
      exact: rest.length === 0,
      rest,
      captures: this.captures,
    };
  }
}

export type Router<
  Result = never,
  KnownResult extends boolean = false,
  Exhaustive extends boolean = false,
> = {
  /**
   * Register a handler with the router. When input is dispatched to
   * the router, the provided handler will be invoked iff the provided path
   * matches the entire input, and is considered to be the best possible match
   * to it.
   *
   * @param path will be matched against input that is provided via
   * `.dispatch()`
   * @param handler will be invoked iff the provided path is considered to be
   * the best match.
   */
  on<
    P extends Path,
    Handler extends (KnownResult extends true
      ? RouteHandler<P, Result>
      : RouteHandler<P, any>),
  >(
    path: P,
    handler: Handler,
  ): Router<
    KnownResult extends true ? Result : Result | ReturnType<Handler>,
    KnownResult,
    Exhaustive
  >;

  /**
   * Register a prefix handler with the router: one that matches any input
   * that starts with the provided path, including the path itself. The
   * handler receives the rest of the input as decoded segments.
   *
   * When a route registered with `.on()` matches the same input, it is
   * preferred over a prefix route; otherwise, whichever route matches the most
   * input wins.
   *
   * @param path will be matched against the start of input that is provided
   * via `.dispatch()`
   * @param handler will be invoked iff the provided path is considered to be
   * the best match.
   */
  onPrefix<
    P extends Path,
    Handler extends (KnownResult extends true
      ? RouteHandler<P, Result>
      : RouteHandler<P, any>),
  >(
    path: P,
    handler: Handler,
  ): Router<
    KnownResult extends true ? Result : Result | ReturnType<Handler>,
    KnownResult,
    Exhaustive
  >;

  /**
   * Provide a handler to the router that will compute a default value when
   * none of its registered paths match the input being dispatched.
   *
   * The handler receives the input that was dispatched.
   */
  default<
    DefaultHandler extends (KnownResult extends true
      ? (input: string) => Result
      : (input: string) => any),
  >(
    f: DefaultHandler,
  ): Router<
    KnownResult extends true ? Result : Result | ReturnType<DefaultHandler>,
    KnownResult,
    true
  >;

  /**
   * Calling this method will cause the router to throw an Error when none
   * of its registered paths match the input being dispatched.
   */
  exhaustive(): Router<Result, KnownResult, true>;

  /**
   * Matches all of this router's registered paths against the provided input string.
   *
   * If at least one registered path matches the input string, this method
   * will determine the one registered path that best matches the input.
   *
   * Only the handler for the best matching path will be called. Its return value,
   * if any, will be returned from this method.
   *
   * If no paths match, but a default handler has been supplied, that handler
   * will be called and its return value will be returned.
   *
   * If no paths match, but `.exhaustive()` has been called, then this method
   * will throw an exception.
   *
   * Otherwise, `null` will be returned.
   *
   * A query string or hash after the pathname doesn't affect which path is
   * chosen. The search params of the chosen path are included in its data.
   *
   * @param input The input string to match against registered paths
   */
  dispatch(input: string): Exhaustive extends true ? Result : Result | null;
};

/**
 * Construct a router.
 *
 * Routers may be used for side effects or for computing values. In either case,
 * a `Result` type may be provided. When provided, the router will ensure that
 * handlers' return values match the provided `Result` type. Otherwise, handlers
 * will be allowed to return any type of data; the router's `.dispatch()` method
 * will then indicate all of the possible types that could be returned.
 */
export const router = <Result = never>(): Router<
  Result,
  [Result] extends [never] ? false : true
> => {
  return new RouterBuilder();
};
