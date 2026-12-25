import type { ConstPath, DataOfPath, Path } from "./definitions";
import { number } from "./number";
import { optional } from "./optional";
import { path } from "./path";
import { string } from "./string";
import { type Equal, expectTrue } from "./type-test-helpers";

const p = path("a", string("id"), optional("g", "x/y", number("n")));
expectTrue<Equal<(typeof p)["repr"], "/a/:id{g: /x/y/:n[number]}?">>();
expectTrue<Equal<DataOfPath<typeof p>, { id: string; g?: { n: number } }>>();

const text = path(optional("full", "full"), "docs");
expectTrue<Equal<(typeof text)["repr"], "{full: /full}?/docs">>();
expectTrue<Equal<DataOfPath<typeof text>, { full?: boolean }>>();

const composed = path(text, string("id"));
expectTrue<
  Equal<DataOfPath<typeof composed>, { full?: boolean; id: string }>
>();

// data can only be omitted if all of it is optional
text.make();
text.make({ full: true });
// @ts-expect-error `id` is required
p.make();
// @ts-expect-error `id` is required
p.make({ g: { n: 1 } });
// @ts-expect-error a group needs all of its data
p.make({ id: "1", g: {} });

// any path is still a `Path`, but one with groups isn't a path without data
export const anyPaths: Path[] = [p, text, composed];
// @ts-expect-error `text` has data
export const constPath: ConstPath = text;

// the same key can be used inside and outside of a group, but not twice
const inside = path(string("id"), optional("g", string("id")));
expectTrue<
  Equal<DataOfPath<typeof inside>, { id: string; g?: { id: string } }>
>();
type Duplicate<K extends string> = {
  [k in `Duplicate path data key: ${K}`]: never;
};
const withSegment = path(string("x"), optional("x", string("n")));
expectTrue<Equal<DataOfPath<typeof withSegment>, Duplicate<"x">>>();
const twoGroups = path(optional("x", "a"), optional("x", "b"));
expectTrue<Equal<DataOfPath<typeof twoGroups>, Duplicate<"x">>>();

// @ts-expect-error groups can't be nested
optional("outer", optional("inner", "x"));
// @ts-expect-error a group can't be empty
optional("empty");
