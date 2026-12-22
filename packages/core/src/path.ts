import type {
  MatchResult,
  Optional,
  Part,
  Path,
  Segment,
  ValidData,
  Variant,
} from "./definitions";
import {
  decodeDataSegment,
  decodePath,
  decodeRest,
  decodeSegment,
  encodeDataSegment,
  encodeSegment,
} from "./encoding";
import type { DecodeResult } from "./prism";
import { textEqual, textSegments, type TextSegments } from "./text";
import { make, type Prettify } from "./util";
import { addSegmentData, countCaptures, variantsOf } from "./variant";

type PathInput = Optional | Segment | Segment[] | string | Path;
type PathInputs = PathInput[];

/**
 * Two parts of a path can't store data under the same key: one would overwrite
 * the other. The merged type then names the duplicate, so that using the
 * path's data is a type error that explains itself.
 */
type MergeData<Acc, D> = D extends null
  ? Acc
  : Acc extends null
    ? D
    : keyof Acc & keyof D extends never
      ? Acc & D
      : DuplicateKey<keyof Acc & keyof D & string>;
type DuplicateKey<K extends string> = {
  [k in `Duplicate path data key: ${K}`]: never;
};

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
                MergeData<Data, I["_data"]>
              >
            : never
  : {
      repr: Repr extends "" ? "/" : Repr;
      data: Data extends null ? null : Prettify<Data>;
    };

const isPath = (maybePath: unknown): maybePath is Path =>
  typeof maybePath === "object" &&
  maybePath !== null &&
  "parts" in maybePath &&
  Array.isArray(maybePath.parts);

/* @__NO_SIDE_EFFECTS__ */
export const path = <const Inputs extends PathInputs>(
  ...inputs: Inputs
): Path<Build<Inputs>["repr"], Build<Inputs>["data"]> => {
  const parts: Part[] = inputs.flatMap((input): Part | Part[] => {
    if (typeof input === "string") {
      return textSegments(input);
    }
    if (isPath(input)) {
      return input.parts;
    }
    return input;
  });

  let repr = "";
  let hasGroups = false;
  for (const part of parts) {
    if (part.type === "optional") {
      hasGroups = true;
      repr += part.repr;
    } else {
      repr += `/${part.repr}`;
    }
  }

  let variants: Variant[];
  let makeUrl: (data?: unknown) => string;
  if (hasGroups) {
    variants = variantsOf(parts);
    const runs = runsOf(parts);
    makeUrl = data => makeRuns(runs, data);
  } else {
    const segments = parts as Segment[];
    variants = [{ segments, groups: null, captures: countCaptures(segments) }];
    const only = run(null, segments);
    makeUrl = data => makeSegments(only, data) || "/";
  }

  const p: Path = make({
    repr: repr || "/",
    parts,
    variants,
    make: makeUrl,
    match: str => matchPath(variants, str),
  });
  // oxlint-disable-next-line typescript/no-unsafe-return
  return p as Path<Build<Inputs>["repr"]>;
};

/** Consecutive segments that are made from the same data. */
type Run = {
  /** The key of the group that the segments are in, if any */
  key: string | null;
  segments: Segment[];
  /** For each text segment, its encoded text */
  texts: string[];
};

const run = (key: string | null, segments: Segment[]): Run => ({
  key,
  segments,
  texts: segments.map(segment =>
    segment.type === "text" ? `/${encodeSegment(segment.text)}` : "",
  ),
});

const runsOf = (parts: Part[]): Run[] => {
  const runs: Run[] = [];
  let required: Segment[] = [];
  const endRequired = () => {
    if (required.length > 0) runs.push(run(null, required));
    required = [];
  };
  for (const part of parts) {
    if (part.type === "optional") {
      endRequired();
      runs.push(run(part.key, part.segments));
    } else {
      required.push(part);
    }
  }
  endRequired();
  return runs;
};

const makeRuns = (runs: Run[], data: unknown): string => {
  let out = "";
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    if (!run) continue;
    if (run.key === null) {
      out += makeSegments(run, data);
    } else {
      // a key like "toString" must not find what every object inherits
      const group =
        data && Object.hasOwn(data, run.key)
          ? (data as Record<string, unknown>)[run.key]
          : undefined;
      if (group !== undefined && group !== null && group !== false)
        out += makeSegments(run, group);
    }
  }
  return out || "/";
};

const makeSegments = ({ segments, texts }: Run, data: unknown): string => {
  let out = "";
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (!segment) continue;
    switch (segment.type) {
      case "text": {
        out += texts[i] ?? "";
        break;
      }
      case "data": {
        out += `/${encodeDataSegment(segment.codec.encode(data))}`;
        break;
      }
      default:
        segment satisfies never;
    }
  }
  return out;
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
  const { segments, groups, captures } = variant;
  // a path with groups always has data, even when none of them are present
  let data: Record<string, unknown> | null = groups ? {} : null;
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
        if (data && groups) addSegmentData(data, groups, i, null);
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
        if (data && groups) {
          addSegmentData(data, groups, i, decoded.data);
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
    data,
    exact: rest.length === 0,
    rest,
    captures,
  };
};
