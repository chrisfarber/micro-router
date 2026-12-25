import type {
  Optional,
  Part,
  Segment,
  ValidData,
  Variant,
} from "./definitions";
import type { Build } from "./path";
import { countCaptures, segmentsMaker } from "./segment";
import { textSegments } from "./text";
import { make } from "./util";

type GroupInput = string | Segment | Segment[];

type GroupData<K extends string, Data> = {
  [k in K]?: Data extends null ? boolean : Data;
};

/**
 * Create an optional group of segments.
 *
 * Either all of the segments in the group are present, or none of them are.
 * The path's data has the group's data under `key`: the merged data of its
 * segments, or, if they have none, `true`. When the group isn't present, `key`
 * is missing.
 *
 * When making a url, the group is included if there's data for `key`.
 *
 * ```ts
 * const Docs = path(optional("locale", string("lang")), "docs");
 * Docs.make({}); // => "/docs"
 * Docs.make({ locale: { lang: "en" } }); // => "/en/docs"
 * ```
 *
 * Each group doubles the number of combinations that a path can match, so use
 * only a few in the same path.
 *
 * Use groups for parts that vary independently of each other. If one part only
 * makes sense after another, like a day after a month, define a separate path
 * for each instead.
 *
 * @param key identifies the group in the path's data
 * @param inputs the text and segments in the group
 */
/* @__NO_SIDE_EFFECTS__ */
export const optional = <
  K extends string,
  const Inputs extends [GroupInput, ...GroupInput[]],
>(
  key: K,
  ...inputs: Inputs
): Optional<
  K,
  `{${K}: ${Build<Inputs>["repr"]}}?`,
  GroupData<K, Build<Inputs>["data"]>
> => {
  const segments: Segment[] = inputs.flatMap(input =>
    typeof input === "string" ? textSegments(input) : input,
  );
  if (segments.length === 0) {
    throw new Error(`optional group "${key}" has no segments`);
  }
  const repr = segments.map(segment => `/${segment.repr}`).join("");
  return make({
    type: "optional",
    key,
    segments,
    expand,
    repr: `{${key}: ${repr}}?` as `{${K}: ${Build<Inputs>["repr"]}}?`,
  });
};

const expand: Optional["expand"] = parts => ({
  variants: variantsOf(parts),
  make: partsMaker(parts),
});

/**
 * Every variant of a path, with the best first: when more than one variant
 * matches the same input, the first is the one to use.
 *
 * Each segment consumes exactly one segment of the input, so which variant is
 * better doesn't depend on the input: the one that consumes the most is best,
 * then the one with the fewest captures, then the one with the most text, then
 * the one with the earliest group. The router prefers text over data too; and
 * its fast path for static routes relies on a static variant being the best one
 * of its length.
 */
const variantsOf = (parts: Part[]): Variant[] => {
  const variants: Variant[] = [];
  collectVariants(variants, parts, 0, [], []);
  // `collectVariants` emits the variants with earlier groups first; sorting is stable
  return variants.sort(
    (a, b) =>
      b.segments.length - a.segments.length ||
      a.captures - b.captures ||
      countData(a.segments) - countData(b.segments),
  );
};

const collectVariants = (
  out: Variant[],
  parts: Part[],
  from: number,
  segments: Segment[],
  groups: (string | null)[],
) => {
  for (let i = from; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (part.type === "optional") {
      collectVariants(
        out,
        parts,
        i + 1,
        [...segments, ...part.segments],
        [...groups, ...part.segments.map(() => part.key)],
      );
    } else {
      segments.push(part);
      groups.push(null);
    }
  }
  out.push({
    segments,
    nestData: segmentData => nestData(groups, segmentData),
    captures: countCaptures(segments),
  });
};

const countData = (segments: Segment[]): number => {
  let count = 0;
  for (const segment of segments) if (segment.type === "data") count += 1;
  return count;
};

/**
 * Build a match's data from the data of each segment, where `groups` has the
 * key of the group that each segment is in, or `null` if it isn't in one. A
 * group's data is an object if any of its segments have data, or `true`
 * otherwise.
 */
const nestData = (
  groups: (string | null)[],
  segmentData: readonly ValidData[],
): Record<string, unknown> => {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < groups.length; i++) {
    const key = groups[i] ?? null;
    const added = segmentData[i];
    if (key === null) {
      if (added) Object.assign(data, added);
      continue;
    }
    // A group's segments are next to each other, so this knows whether the
    // group has data yet without looking, which could find an inherited
    // property.
    const current = groups[i - 1] === key ? data[key] : true;
    if (!added) {
      data[key] = current;
    } else if (typeof current === "object") {
      Object.assign(current as object, added);
    } else {
      // A copy, because `added` may belong to a codec. Spreading it instead is
      // slower in Fastly Compute.
      data[key] = Object.assign({}, added);
    }
  }
  return data;
};

/** Like `segmentsMaker`, but for parts that include groups. */
const partsMaker = (parts: Part[]): ((data: unknown) => string) => {
  /** `key` is that of the group that the segments are in, if any */
  const runs: { key: string | null; make: (data: unknown) => string }[] = [];
  let required: Segment[] = [];
  const endRequired = () => {
    if (required.length > 0) {
      runs.push({ key: null, make: segmentsMaker(required) });
    }
    required = [];
  };
  for (const part of parts) {
    if (part.type === "optional") {
      endRequired();
      runs.push({ key: part.key, make: segmentsMaker(part.segments) });
    } else {
      required.push(part);
    }
  }
  endRequired();

  return data => {
    let out = "";
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i];
      if (!run) continue;
      if (run.key === null) {
        out += run.make(data);
      } else if (data && Object.hasOwn(data, run.key)) {
        // checked with `hasOwn` because a key like "toString" must not find
        // what every object inherits
        const group = (data as Record<string, unknown>)[run.key];
        if (group !== undefined && group !== null && group !== false) {
          out += run.make(group);
        }
      }
    }
    return out;
  };
};
