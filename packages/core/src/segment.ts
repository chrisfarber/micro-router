import type { Codec } from "./codec";
import type { DataSegment, Segment, ValidData } from "./definitions";
import { encodeDataSegment, encodeSegment } from "./encoding";
import { make } from "./util";

/* @__NO_SIDE_EFFECTS__ */
export const dataSegment = <Repr extends string, Data extends ValidData>(opts: {
  repr: Repr;
  captures?: number;
  codec: Codec<Data>;
}): DataSegment<Repr, Data> =>
  make({
    type: "data",
    repr: opts.repr,
    captures: opts.captures ?? 1,
    codec: opts.codec,
  });

export const countCaptures = (segments: Segment[]): number => {
  let captures = 0;
  for (const segment of segments) captures += segment.captures;
  return captures;
};

/** Returns a function that makes the part of a url for `segments`. */
export const segmentsMaker = (
  segments: Segment[],
): ((data: unknown) => string) => {
  const texts = segments.map(segment =>
    segment.type === "text" ? `/${encodeSegment(segment.text)}` : "",
  );
  return data => {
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
};
