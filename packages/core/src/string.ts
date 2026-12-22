import { codec, type Codec } from "./codec";
import { dataSegment } from "./segment";
import type { DataSegment } from "./definitions";
import { identityPrism } from "./prism";
import { type Keyed } from "./util";

/** A codec for any string, unchanged. */
export const matchString: Codec<string> = identityPrism<string>();

/**
 * Construct a path segment that matches any string and captures it
 * under the provided `key`.
 */
/* @__NO_SIDE_EFFECTS__ */
export const string = <K extends string>(
  key: K,
): DataSegment<`:${K}`, Keyed<K, string>> =>
  dataSegment({
    repr: `:${key}`,
    codec: codec(
      text => {
        const data = {} as Keyed<K, string>;
        data[key] = text;
        return { ok: true, data };
      },
      data => data[key],
    ),
  });
