/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Codec } from "./codec";
import type { DataArgs } from "./definitions";
import type { MergeData } from "./path";
import { make, type Prettify } from "./util";

/**
 * How a search param that always has a value is read and written. It receives
 * every value that its key has in the url, which may be none.
 */
export interface Param<T> {
  readonly type: "param";
  readonly decode: (values: string[]) => T;
  /** Returning no values omits the param from the url. */
  readonly encode: (value: T) => string[];
  _data: T;
}

/**
 * The params of a search, by key. A codec on its own is a param that's missing
 * from the data when it's missing from the url, or isn't valid.
 */
export type ParamInputs = Record<string, Codec<any> | Param<any>>;

type ParamsData<Ps extends ParamInputs> = {
  [K in keyof Ps as Ps[K] extends Param<any> ? K : never]: Ps[K] extends Param<
    infer T
  >
    ? T
    : never;
} & {
  [K in keyof Ps as Ps[K] extends Param<any> ? never : K]?: Ps[K] extends Codec<
    infer T
  >
    ? T
    : never;
};

export interface Search<Data = any> {
  readonly type: "search";
  readonly params: Record<string, Param<any>>;
  /**
   * Read the params from a query string, with or without its leading `?`. This
   * never fails: params that aren't valid are treated as missing, and unknown
   * params are ignored.
   */
  readonly parse: (query: string) => Data;
  /**
   * Make a query string, including its leading `?`, or an empty string if there
   * is nothing to write. Every param can be omitted.
   */
  readonly make: (...args: DataArgs<Partial<Data>>) => string;
  readonly _data: Data;
}

type SearchInput = Search | ParamInputs;

type BuildSearch<Is extends SearchInput[], Data = null> = Is extends [
  infer I,
  ...infer Rest extends SearchInput[],
]
  ? I extends Search
    ? BuildSearch<Rest, MergeData<Data, I["_data"]>>
    : I extends ParamInputs
      ? BuildSearch<Rest, MergeData<Data, ParamsData<I>>>
      : never
  : Data extends null
    ? Record<never, never>
    : Prettify<Data>;

const isSearch = (input: SearchInput): input is Search =>
  input.type === "search";

const isParam = (input: Codec<any> | Param<any>): input is Param<any> =>
  "type" in input;

const optionalParam = <T>(codec: Codec<T>): Param<T | undefined> =>
  make({
    type: "param",
    decode: ([first]) => {
      if (first === undefined) return undefined;
      const decoded = codec.decode(first);
      return decoded.ok ? decoded.data : undefined;
    },
    encode: value => (value === undefined ? [] : [codec.encode(value)]),
  });

/**
 * A search param that has the value `defaultValue` when it's missing or isn't
 * valid. The default is never written to a url.
 */
/* @__NO_SIDE_EFFECTS__ */
export const withDefault = <T>(
  codec: Codec<T>,
  defaultValue: NoInfer<T>,
): Param<T> => {
  const param = optionalParam(codec);
  return make({
    type: "param",
    decode: values => {
      const value = param.decode(values);
      return value === undefined ? defaultValue : value;
    },
    encode: value => {
      // compared as text, so that this works for values like dates
      const text = codec.encode(value);
      return text === codec.encode(defaultValue) ? [] : [text];
    },
  });
};

/**
 * A search param that can be repeated, like `?tag=a&tag=b`. Its data is an
 * array, without the values that aren't valid.
 */
/* @__NO_SIDE_EFFECTS__ */
export const many = <T>(codec: Codec<T>): Param<T[]> =>
  make({
    type: "param",
    decode: values =>
      values.flatMap(value => {
        const decoded = codec.decode(value);
        return decoded.ok ? [decoded.data] : [];
      }),
    encode: values => values.map(value => codec.encode(value)),
  });

/**
 * Define a set of search params, from params by key, other searches, or both.
 *
 * ```ts
 * const Paging = search({ page: withDefault(matchNumber, 1) });
 * const Filters = search(Paging, { q: matchString, tag: many(matchString) });
 *
 * Filters.parse("?q=cats"); // => { page: 1, q: "cats", tag: [] }
 * Filters.make({ page: 2, tag: ["a", "b"] }); // => "?page=2&tag=a&tag=b"
 * ```
 *
 * The same key can't be defined twice.
 */
/* @__NO_SIDE_EFFECTS__ */
export const search = <Inputs extends SearchInput[]>(
  ...inputs: Inputs
): Search<BuildSearch<Inputs>> => {
  const all = new Map<string, Param<any>>();
  for (const input of inputs) {
    const added = isSearch(input) ? input.params : input;
    for (const [key, param] of Object.entries(added)) {
      if (all.has(key)) throw new Error(`duplicate search param: "${key}"`);
      all.set(key, isParam(param) ? param : optionalParam(param));
    }
  }
  const params = [...all];

  const result: Search = make({
    type: "search",
    // `fromEntries` can define any key, even one like "__proto__"
    params: Object.fromEntries(params),
    parse: query => {
      const values = new URLSearchParams(query);
      const data: [string, unknown][] = [];
      for (const [key, param] of params) {
        const value: unknown = param.decode(values.getAll(key));
        if (value !== undefined) data.push([key, value]);
      }
      return Object.fromEntries(data);
    },
    make: (data?: Record<string, unknown>) => {
      const values = new URLSearchParams();
      for (const [key, param] of params) {
        if (!data || !Object.hasOwn(data, key)) continue;
        const value = data[key];
        if (value === undefined) continue;
        for (const text of param.encode(value)) values.append(key, text);
      }
      const query = values.toString();
      return query && `?${query}`;
    },
  });
  // oxlint-disable-next-line typescript/no-unsafe-return
  return result;
};
