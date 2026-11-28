import type { Part, Segment, ValidData, Variant } from "./definitions";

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
export const variantsOf = (parts: Part[]): Variant[] => {
  const variants: Variant[] = [];
  expand(variants, parts, 0, [], []);
  // `expand` emits the variants with earlier groups first; sorting is stable
  return variants.sort(
    (a, b) =>
      b.segments.length - a.segments.length ||
      a.captures - b.captures ||
      countData(a.segments) - countData(b.segments),
  );
};

const expand = (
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
      expand(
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
  out.push({ segments, groups, captures: countCaptures(segments) });
};

export const countCaptures = (segments: Segment[]): number => {
  let captures = 0;
  for (const segment of segments) captures += segment.captures;
  return captures;
};

const countData = (segments: Segment[]): number => {
  let count = 0;
  for (const segment of segments) if (segment.type === "data") count += 1;
  return count;
};

/**
 * Add the data from a variant's segment at `index` to the data of the match. A
 * group's data is an object if any of its segments produce data, or `true`
 * otherwise.
 */
export const addSegmentData = (
  data: Record<string, unknown>,
  groups: (string | null)[],
  index: number,
  segmentData: ValidData,
): void => {
  const key = groups[index] ?? null;
  if (key === null) {
    if (segmentData) Object.assign(data, segmentData);
    return;
  }
  // A group's segments are next to each other, so this knows whether the group
  // has data yet without looking, which could find an inherited property.
  const current = groups[index - 1] === key ? data[key] : true;
  if (!segmentData) {
    data[key] = current;
  } else if (typeof current === "object") {
    Object.assign(current as object, segmentData);
  } else {
    // A copy, because `segmentData` may belong to a codec. Spreading it instead
    // is slower in Fastly Compute.
    data[key] = Object.assign({}, segmentData);
  }
};
