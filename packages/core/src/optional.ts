import type { Optional, Segment } from "./definitions";
import type { Build } from "./path";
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
    repr: `{${key}: ${repr}}?` as `{${K}: ${Build<Inputs>["repr"]}}?`,
  });
};
