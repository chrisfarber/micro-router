export type {
  NoData,
  ValidData,
  Path,
  ConstPath,
  ParametricPath,
  DataOfPath,
  DataArgs,
  Optional,
  Part,
  Variant,
  Segment,
  TextSegment,
  DataSegment,
  ReadableRepresentationOfPath,
  MatchResult,
  MatchSuccess,
  MatchSuccessForPath,
  MatchFailure,
  MatchResultForPath,
  TypeIndicator,
  StringTypeIndicator,
} from "./definitions";

export type { LeadingSlash, StripLeadingSlash } from "./util";

export { path } from "./path";
export { dataSegment } from "./segment";
export { optional } from "./optional";
export {
  textSegments,
  textEnum,
  matchEnum,
  type TextSegments,
  type TextSegmentsOptions,
} from "./text";
export { matchString, string } from "./string";
export { matchNumber, number } from "./number";
export {
  regexp,
  type RegexpCodec,
  type RegexpOptions,
  type RegexpCodecOptions,
} from "./regexp";

export {
  search,
  withDefault,
  many,
  type Search,
  type Param,
  type ParamInputs,
} from "./search";
export {
  url,
  type Url,
  type AnyUrl,
  type Target,
  type DataOf,
  type InputOf,
} from "./url";

export { type Prism, prism, mapPrism, identityPrism, keyBy } from "./prism";

export { type Codec, codec, mapCodec } from "./codec";

export { type Router, type RouteHandler, router } from "./router";
