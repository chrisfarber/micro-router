import type {
  MatchResult,
  Optional,
  Part,
  Path,
  SearchPath,
  Segment,
  ValidData,
  Variant,
} from "./definitions";
import {
  decodeDataSegment,
  decodePath,
  decodeRest,
  decodeSegment,
} from "./encoding";
import type { DecodeResult } from "./prism";
import { addSearch, pathnameEnd } from "./query";
import type { Search } from "./search";
import { countCaptures, segmentsMaker } from "./segment";
import { textEqual, textSegments, type TextSegments } from "./text";
import { make, type Prettify } from "./util";

type PathInput = Optional | Segment | Segment[] | string | Path;
type PathInputs = PathInput[];

/**
 * Two parts of a path can't store data under the same key: one would overwrite
 * the other. The merged type then names the duplicate, so that using the
 * path's data is a type error that explains itself.
 */
export type MergeData<Acc, D> = D extends null
  ? Acc
  : Acc extends null
    ? D
    : keyof Acc & keyof D extends never
      ? Acc & D
      : DuplicateKey<keyof Acc & keyof D & string>;
type DuplicateKey<K extends string> = {
  [k in `Duplicate path data key: ${K}`]: never;
};

/** The data of a path without its search params, which aren't composed. */
type OwnData<P extends Path> = P extends { _pathData: infer Data }
  ? Data
  : P["_data"];

export type Build<
  Is extends PathInputs,
  Repr extends string = "",
  Data = null,
> = Is extends [infer I, ...infer Rest extends PathInputs]
  ? I extends string
    ? Build<[...TextSegments<I>, ...Rest], Repr, Data>
    : I extends Optional
      ? Build<Rest, `${Repr}${I["repr"]}`, MergeData<Data, I["_data"]>>
      : I extends Segment
        ? Build<Rest, `${Repr}/${I["repr"]}`, MergeData<Data, I["_data"]>>
        : I extends Segment[]
          ? Build<[...I, ...Rest], Repr, Data>
          : I extends Path
            ? Build<
                Rest,
                I["repr"] extends "/" ? Repr : `${Repr}${I["repr"]}`,
                MergeData<Data, OwnData<I>>
              >
            : never
  : {
      repr: Repr extends "" ? "/" : Repr;
      data: Data extends null ? null : Prettify<Data>;
    };

type BuiltPath<Is extends unknown[]> = Is extends [
  ...infer Inputs extends PathInputs,
  Search<infer SearchData>,
]
  ? SearchPath<Build<Inputs>["repr"], Build<Inputs>["data"], SearchData>
  : Is extends PathInputs
    ? Path<Build<Is>["repr"], Build<Is>["data"]>
    : never;

const isSearch = (input: PathInput | Search | undefined): input is Search =>
  typeof input === "object" && "type" in input && input.type === "search";

const isPath = (maybePath: unknown): maybePath is Path =>
  typeof maybePath === "object" &&
  maybePath !== null &&
  "parts" in maybePath &&
  Array.isArray(maybePath.parts);

/**
 * Define a path from text, segments, and other paths. Its last argument can be
 * the search params that belong to it, whose data is nested under `search`.
 *
 * ```ts
 * const Users = path("users", search({ q: matchString }));
 * Users.make({ search: { q: "ann" } }); // => "/users?q=ann"
 * const User = path(Users, string("id")); // doesn't have `q`
 * ```
 *
 * A path never gets the search params of the paths that it's composed from.
 */
/* @__NO_SIDE_EFFECTS__ */
export const path = <const Inputs extends PathInputs | [...PathInputs, Search]>(
  ...inputs: Inputs
): BuiltPath<Inputs> => {
  const last = inputs.at(-1);
  const search = isSearch(last) ? last : null;
  const partInputs = (search ? inputs.slice(0, -1) : inputs) as PathInputs;
  const parts: Part[] = partInputs.flatMap((input): Part | Part[] => {
    if (typeof input === "string") {
      return textSegments(input);
    }
    if (isPath(input)) {
      return input.parts;
    }
    return input;
  });

  let repr = "";
  let group: Optional | null = null;
  for (const part of parts) {
    if (part.type === "optional") {
      group = part;
      repr += part.repr;
    } else {
      repr += `/${part.repr}`;
    }
  }

  let variants: Variant[];
  let makeUrl: (data: unknown) => string;
  if (group) {
    ({ variants, make: makeUrl } = group.expand(parts));
  } else {
    const segments = parts as Segment[];
    variants = [
      { segments, nestData: null, captures: countCaptures(segments) },
    ];
    makeUrl = segmentsMaker(segments);
  }

  const p: Path = make({
    repr: repr || "/",
    parts,
    variants,
    search,
    make: (data?: { search?: Record<string, unknown> }) => {
      const pathname = makeUrl(data) || "/";
      return search ? pathname + search.make(data?.search) : pathname;
    },
    match: str => {
      const end = pathnameEnd(str);
      const match = matchPath(variants, end < 0 ? str : str.slice(0, end));
      return match.ok ? addSearch(p, match, str, end) : match;
    },
  });
  return p as BuiltPath<Inputs>;
};

const matchPath = (variants: Variant[], input: string): MatchResult => {
  // only a path containing escapes needs to be decoded
  const encoded = input.includes("%");
  const parts = splitPath(encoded ? decodePath(input) : input);
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    if (!variant || variant.segments.length > parts.length) continue;
    const result = matchVariant(variant, encoded, parts);
    // the variants are sorted, so the first match is the best one
    if (result.ok) return result;
  }
  return { ok: false };
};

/** The segments of `path`, without the empty ones. */
const splitPath = (path: string): string[] => {
  const parts: string[] = [];
  const all = path.split("/");
  for (let i = 0; i < all.length; i++) {
    const part = all[i];
    if (part) parts.push(part);
  }
  return parts;
};

/** Match a variant against `parts`, which has at least as many segments. */
const matchVariant = (
  variant: Variant,
  encoded: boolean,
  parts: string[],
): MatchResult => {
  const { segments, nestData, captures } = variant;
  let data: Record<string, unknown> | null = null;
  // with groups, the data of each segment, to be nested at the end
  const segmentData: ValidData[] | null = nestData ? [] : null;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const part = parts[i];
    if (!segment) continue;
    if (part === undefined) return { ok: false };
    switch (segment.type) {
      case "text": {
        if (!textEqual(part, segment.text, segment.caseSensitive)) {
          // only escapes of reserved characters survive decodePath
          const decoded =
            encoded && part.includes("%") ? decodeSegment(part) : null;
          if (
            decoded === null ||
            !textEqual(decoded, segment.text, segment.caseSensitive)
          ) {
            return { ok: false };
          }
        }
        segmentData?.push(null);
        break;
      }
      case "data": {
        const text = decodeDataSegment(part, encoded);
        if (text === null) {
          return { ok: false };
        }
        const decoded: DecodeResult<ValidData> = segment.codec.decode(text);
        if (!decoded.ok) {
          return { ok: false };
        }
        if (segmentData) {
          segmentData.push(decoded.data);
        } else if (decoded.data) {
          data = Object.assign(data ?? {}, decoded.data);
        }
        break;
      }
      default:
        segment satisfies never;
    }
  }

  const rest = decodeRest(parts, segments.length, encoded);
  if (rest === null) {
    return { ok: false };
  }
  return {
    ok: true,
    data: nestData && segmentData ? nestData(segmentData) : data,
    exact: rest.length === 0,
    rest,
    captures,
  };
};
