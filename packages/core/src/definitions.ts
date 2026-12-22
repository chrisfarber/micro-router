/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Codec } from "./codec";
import type { MergeData as MergeDistinct } from "./path";
import type { Search } from "./search";
import type { Prettify } from "./util";

/** Paths that do not emit any data emit null */
export type NoData = null;
/** Paths must emit data that's either null or a map of strings to data */
export type ValidData = NoData | Record<string, unknown>;
/** Merge two data; nulls are ignored */
export type MergeData<L extends ValidData, R extends ValidData> = Prettify<
  L extends null ? (R extends null ? null : R) : R extends null ? L : L & R
>;
/** Merge a set of data types */
export type MergeDatas<Ds extends ValidData[]> = Ds extends []
  ? null
  : Ds extends [
        infer D extends ValidData,
        infer D2 extends ValidData,
        ...infer Rest extends ValidData[],
      ]
    ? MergeDatas<[MergeData<D, D2>, ...Rest]>
    : Ds[0];

/** The arguments for a path's data, which can be omitted if it's all optional */
export type DataArgs<Data> =
  Record<never, never> extends Data ? [data?: Data] : [data: Data];

export interface Path<
  Pathname extends string = string,
  Data extends ValidData = any,
> {
  readonly repr: Pathname;
  readonly parts: Part[];
  /** Every variant of the path, best first. */
  readonly variants: readonly Variant[];
  /** The search params of the path, which paths composed from it don't have. */
  readonly search: Search | null;
  readonly make: (...args: DataArgs<Data>) => string;
  /**
   * Match a pathname, which can be followed by a query string and a hash. Only
   * the pathname decides whether it matches.
   */
  readonly match: (str: string) => MatchResult<Data>;
  readonly _data: Data;
}

/**
 * A path with search params, whose data is nested under `search`. `Data` is the
 * data of the path on its own.
 */
export interface SearchPath<
  Pathname extends string,
  Data extends ValidData,
  SearchData,
> extends Omit<
  Path<Pathname, Prettify<MergeDistinct<Data, { search: SearchData }>>>,
  "make" | "search"
> {
  readonly search: Search<SearchData>;
  readonly make: (...args: DataArgs<this["_input"]>) => string;
  /** Every search param can be omitted when making a url. */
  readonly _input: Prettify<
    MergeDistinct<Data, { search?: Partial<SearchData> }>
  >;
  readonly _pathData: Data;
}

export type Part = Segment | Optional;

/**
 * One of the possible combinations of a path's optional groups. A path without
 * groups has a single variant.
 */
export interface Variant {
  /** The segments this variant must match, in order. */
  readonly segments: Segment[];
  /**
   * Builds the data of a match from the data of each of the segments, nesting
   * what belongs to a group. Missing entries count as `null`. This is `null` if the path has no groups, so that
   * paths without them don't depend on any code for groups.
   */
  readonly nestData:
    | ((segmentData: readonly ValidData[]) => Record<string, unknown>)
    | null;
  /** The number of dynamic data captures in this variant's segments. */
  readonly captures: number;
}

/** A group of segments that are either all present, or all missing. */
export interface Optional<
  K extends string = string,
  Repr extends string = string,
  Data extends ValidData = any,
> {
  readonly type: "optional";
  readonly key: K;
  readonly segments: Segment[];
  readonly repr: Repr;
  /**
   * Expands all of a path's parts, including other groups. `path()` gets this
   * from the group, rather than importing it, so that an app only includes the
   * code for groups if it uses `optional()`.
   */
  readonly expand: (parts: Part[]) => {
    variants: Variant[];
    make: (data: unknown) => string;
  };
  _data: Data;
}

interface SegmentBase<
  Type extends string,
  Repr extends string,
  Data extends ValidData,
> {
  /**
   * The type of the segment
   */
  readonly type: Type;

  /**
   * The number of dynamic data captures produced by this segment.
   */
  readonly captures: number;

  /** The human readable representation of the segment, without slashes */
  readonly repr: Repr;

  /** The data extracted by the segment */
  _data: Data;
}

export interface TextSegment<Text extends string> extends SegmentBase<
  "text",
  Text,
  null
> {
  text: Text;
  caseSensitive?: boolean;
}

export interface DataSegment<
  Repr extends string,
  Data extends ValidData,
> extends SegmentBase<"data", Repr, Data> {
  codec: Codec<Data>;
}

export type Segment<Repr extends string = string, T extends ValidData = any> =
  | TextSegment<Repr>
  | DataSegment<Repr, T>;

/** The data from matching a path. */
export type DataOfPath<P extends Path> = P["_data"];
/** The data needed to make a path, where all of `search` is optional. */
export type InputOfPath<P extends Path> = P extends { _input: infer Input }
  ? Input
  : P["_data"];
export type ReadableRepresentationOfPath<P extends Path> = P["repr"];

export type ConstPath<P extends string = string> = Path<P, NoData>;
export type ParametricPath<
  P extends string = string,
  Data extends Record<string, unknown> = Record<string, unknown>,
> = Path<P, Data>;

/**
 * A failed match. At runtime this is only `{ ok: false }`; the other fields are
 * declared so that a `MatchResult` can be destructured, with `ok` narrowing the
 * fields of a `MatchSuccess`.
 */
export type MatchFailure = {
  ok: false;
  data?: never;
  exact?: never;
  rest?: never;
  captures?: never;
};
export type MatchSuccess<D extends ValidData = ValidData> = {
  ok: true;
  data: D;
  /** Whether the path consumed the entire input, leaving `rest` empty. */
  exact: boolean;
  /**
   * The decoded segments of the input that follow the matched path. Empty
   * segments are skipped.
   */
  rest: string[];
  captures: number;
};
export type MatchSuccessForPath<P extends Path> = MatchSuccess<DataOfPath<P>>;
export type MatchResult<D extends ValidData = ValidData> =
  | MatchFailure
  | MatchSuccess<D>;
export type MatchResultForPath<P extends Path> = MatchResult<DataOfPath<P>>;

export type TypeIndicator<T extends string> = `[${T}]`;
export type StringTypeIndicator = TypeIndicator<"string">;
