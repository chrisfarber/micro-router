import { codec, type Codec } from "./codec";
import type { DataSegment, TextSegment } from "./definitions";
import { keyBy } from "./prism";
import { dataSegment } from "./segment";
import { make, type Join, type Keyed } from "./util";

type SplitText<
  S extends string,
  Acc extends TextSegment<string>[] = [],
> = S extends `${infer L}/${infer R}`
  ? SplitText<R, L extends "" ? Acc : [...Acc, TextSegment<L>]>
  : S extends ""
    ? Acc
    : [...Acc, TextSegment<S>];

export type TextSegments<S extends string> = SplitText<S>;

export type TextSegmentsOptions = {
  caseSensitive?: boolean;
};

/**
 * Build text segments from a literal string.
 */
/* @__NO_SIDE_EFFECTS__ */
export const textSegments = <Text extends string>(
  text: Text,
  options?: TextSegmentsOptions,
): TextSegments<Text> => {
  const caseSensitive = options?.caseSensitive ?? false;
  const out: TextSegment<string>[] = [];
  for (const segment of text.split("/")) {
    if (segment) {
      out.push(
        make({
          type: "text",
          captures: 0,
          repr: segment,
          text: segment,
          caseSensitive,
        }),
      );
    }
  }
  return out as TextSegments<Text>;
};

/**
 * A codec for one of a fixed set of strings. Unless `caseSensitive` is `true`,
 * any casing of an option is decoded as the option.
 */
/* @__NO_SIDE_EFFECTS__ */
export const matchEnum = <const Opts extends string[]>(
  options: Opts,
  { caseSensitive = false }: { caseSensitive?: boolean } = {},
): Codec<Opts[number]> => {
  const normalize = (str: string) => (caseSensitive ? str : str.toLowerCase());
  const byText = new Map<string, Opts[number]>(
    options.map(o => [normalize(o), o]),
  );
  return codec<Opts[number]>(
    str => {
      const data = byText.get(normalize(str));
      return data === undefined ? { ok: false } : { ok: true, data };
    },
    str => str,
  );
};

type TextEnumRepr<
  K extends string,
  Opts extends string[],
> = `:${K}(${Join<Opts, "|">})`;

/* @__NO_SIDE_EFFECTS__ */
export const textEnum = <K extends string, const Opts extends string[]>(opts: {
  key: K;
  options: Opts;
  caseSensitive?: boolean;
}): DataSegment<TextEnumRepr<K, Opts>, Keyed<K, Opts[number]>> => {
  const { key, caseSensitive, options } = opts;
  return dataSegment({
    repr: `:${key}(${options.join("|")})` as TextEnumRepr<K, Opts>,
    codec: keyBy(key, matchEnum(options, { caseSensitive })),
  });
};

export const caseInsensitiveEqual = (l: string, r: string): boolean =>
  l.toLowerCase() === r.toLowerCase();

export const textEqual = (
  l: string,
  r: string,
  caseSensitive?: boolean,
): boolean => (caseSensitive ? l === r : caseInsensitiveEqual(l, r));
