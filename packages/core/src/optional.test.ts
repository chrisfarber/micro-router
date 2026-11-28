import { describe, expect, it } from "vitest";
import type { Path } from "./definitions";
import { codec } from "./codec";
import { number } from "./number";
import { optional } from "./optional";
import { path } from "./path";
import { regexp } from "./regexp";
import { router } from "./router";
import { dataSegment } from "./segment";
import { string } from "./string";
import { textEnum, textSegments } from "./text";

const lang = textEnum({ key: "lang", options: ["en", "fr"] });

const Trailing = path("docs", optional("version", number("n")));
const Leading = path(optional("locale", lang), "docs");
const Text = path("list", optional("all", "all"), "items");
const OnlyGroup = path(optional("maybe", "some/thing"));
const Mixed = path("a", optional("range", "from", string("x"), string("y")));
const TextLast = path("a", optional("g", string("x"), "end"));
const Two = path("s", optional("l", lang), optional("n", number("n")), "e");
const Required = path("u", string("id"), optional("tab", string("name")));
const Ambiguous = path(
  "u",
  optional("a", string("a")),
  optional("b", string("b")),
);
const Specific = path("u", optional("a", string("a")), optional("b", "b"));
const Uneven = path(
  optional("o1", string("p")),
  optional("o2", string("q"), "z"),
);
const Shared = path("x", optional("a", "y"), optional("b", "y"));
const Sensitive = path(
  "a",
  optional("up", textSegments("UP", { caseSensitive: true })),
);
/** Matches `b` as data, but doesn't count as a capture. */
const free = regexp("x", /b/, { captures: 0 });
/** Matches anything, without producing data. */
const star = dataSegment({
  repr: "*",
  captures: 0,
  codec: codec(
    () => ({ ok: true, data: null }),
    () => "any",
  ),
});
const FreeOrText = path("a", optional("g1", free), optional("g2", "b"));
const Star = path("a", star, optional("g", star, "x"));
const Inherited = path("a", optional("toString", "all"));
const InheritedData = path("a", optional("constructor", string("x")));
const Child = path(Leading, "page", number("page"));

type Case = [
  name: string,
  path: Path,
  input: string,
  expected: null | { data: unknown; rest?: string[]; captures?: number },
];

/**
 * What a path with groups matches. Each case is checked against both
 * `path.match()` and the router, which have separate implementations.
 */
const cases: Case[] = [
  ["trailing: missing", Trailing, "/docs", { data: {} }],
  ["trailing: present", Trailing, "/docs/2", { data: { version: { n: 2 } } }],
  ["trailing: invalid", Trailing, "/docs/x", { data: {}, rest: ["x"] }],
  [
    "trailing: extra",
    Trailing,
    "/docs/2/x",
    { data: { version: { n: 2 } }, rest: ["x"] },
  ],
  [
    "trailing: slashes",
    Trailing,
    "//docs//2/",
    { data: { version: { n: 2 } } },
  ],

  ["leading: missing", Leading, "/docs", { data: {} }],
  [
    "leading: present",
    Leading,
    "/fr/docs",
    { data: { locale: { lang: "fr" } } },
  ],
  ["leading: invalid", Leading, "/de/docs", null],
  ["leading: alone", Leading, "/fr", null],

  ["text: missing", Text, "/list/items", { data: {} }],
  ["text: present", Text, "/LIST/all/items/", { data: { all: true } }],
  [
    "text: extra",
    Text,
    "/list/all/items/1",
    { data: { all: true }, rest: ["1"] },
  ],
  ["case-sensitive text: present", Sensitive, "/a/UP", { data: { up: true } }],
  [
    "case-sensitive text: wrong case",
    Sensitive,
    "/a/up",
    { data: {}, rest: ["up"] },
  ],

  ["only a group: empty", OnlyGroup, "", { data: {} }],
  ["only a group: missing", OnlyGroup, "/", { data: {} }],
  [
    "only a group: present",
    OnlyGroup,
    "/some/thing",
    { data: { maybe: true } },
  ],
  ["only a group: partial", OnlyGroup, "/some", { data: {}, rest: ["some"] }],

  ["many segments: missing", Mixed, "/a", { data: {} }],
  [
    "many segments: present",
    Mixed,
    "/a/from/1/2",
    { data: { range: { x: "1", y: "2" } } },
  ],
  [
    "many segments: partial",
    Mixed,
    "/a/from/1",
    { data: {}, rest: ["from", "1"] },
  ],
  ["text after data", TextLast, "/a/1/end", { data: { g: { x: "1" } } }],

  ["two: neither", Two, "/s/e", { data: {} }],
  ["two: first", Two, "/s/en/e", { data: { l: { lang: "en" } } }],
  ["two: second", Two, "/s/7/e", { data: { n: { n: 7 } } }],
  ["two: both", Two, "/s/en/7/e", { data: { l: { lang: "en" }, n: { n: 7 } } }],
  ["two: wrong order", Two, "/s/7/en/e", null],

  ["with required data: missing", Required, "/u/1", { data: { id: "1" } }],
  [
    "with required data: present",
    Required,
    "/u/1/x",
    { data: { id: "1", tab: { name: "x" } } },
  ],
  [
    "encoded",
    Required,
    "/u/a%2Fb/%25",
    { data: { id: "a/b", tab: { name: "%" } } },
  ],
  [
    "empty string",
    Required,
    "/u/1/,",
    { data: { id: "1", tab: { name: "" } } },
  ],

  [
    "ambiguous: the earliest group wins",
    Ambiguous,
    "/u/7",
    { data: { a: { a: "7" } }, captures: 1 },
  ],
  [
    "ambiguous: fewest captures wins",
    Specific,
    "/u/b",
    { data: { b: true }, captures: 0 },
  ],
  [
    "ambiguous: most input wins",
    Uneven,
    "/foo/z",
    { data: { o2: { q: "foo" } }, captures: 1 },
  ],
  ["ambiguous: text", Shared, "/x/y", { data: { a: true } }],

  [
    "ambiguous: text wins over data that isn't a capture",
    FreeOrText,
    "/a/b",
    { data: { g2: true }, captures: 0 },
  ],
  ["segments without data: missing", Star, "/a/1", { data: {} }],
  ["segments without data: present", Star, "/a/1/2/x", { data: { g: true } }],
  ["a path without data", path("a", star), "/a/1", { data: null }],
  ["inherited key: missing", Inherited, "/a", { data: {} }],
  ["inherited key: present", Inherited, "/a/all", { data: { toString: true } }],
  [
    "inherited key: data",
    InheritedData,
    "/a/1",
    { data: { constructor: { x: "1" } } },
  ],

  ["composed: missing", Child, "/docs/page/1", { data: { page: 1 } }],
  [
    "composed: present",
    Child,
    "/en/docs/page/1",
    { data: { locale: { lang: "en" }, page: 1 } },
  ],
];

describe("matching optional groups", () => {
  it.each(cases)("%s", (_name, p, input, expected) => {
    const rest = expected?.rest ?? [];
    const result = expected && {
      ok: true,
      data: expected.data,
      exact: rest.length === 0,
      rest,
      captures: expected.captures ?? (expect.any(Number) as number),
    };
    expect(p.match(input)).toEqual(result ?? { ok: false });

    const exact = router().on(p, match => match);
    expect(exact.dispatch(input)).toEqual(result?.exact ? result : null);

    const prefix = router().onPrefix(p, match => match);
    expect(prefix.dispatch(input)).toEqual(result);

    // both kinds of route at once, without the fast path for static routes
    const trie = router()
      .on(path(textSegments("Unrelated", { caseSensitive: true })), () => null)
      .onPrefix(p, match => match)
      .on(p, match => match);
    expect(trie.dispatch(input)).toEqual(result);
  });
});

describe("routing optional groups", () => {
  it("breaks ties the same way, whichever routes were registered first", () => {
    const [a, b] = [string("a"), string("b")];
    const p = path("u", optional("a", a), optional("b", b));
    const r = router()
      // puts `b` ahead of `a` in the trie
      .on(path("u", b, "other"), () => "other")
      .on(p, ({ data }) => data);
    expect(r.dispatch("/u/7")).toEqual({ a: { a: "7" } });
    expect(p.match("/u/7")).toMatchObject({ data: { a: { a: "7" } } });
  });

  it("prefers a more specific route over a group", () => {
    const r = router()
      .on(path("docs", optional("page", string("name"))), ({ data }) => data)
      .on(path("docs", "about"), () => "about");
    expect(r.dispatch("/docs/about")).toEqual("about");
    expect(r.dispatch("/docs/other")).toEqual({ page: { name: "other" } });
  });

  it("doesn't hand out an object that belongs to a codec", () => {
    const owned = { x: "1" };
    const segment = dataSegment({
      repr: ":x",
      codec: codec(
        () => ({ ok: true, data: owned }),
        () => "1",
      ),
    });
    const p = path(optional("g", segment));
    const match = p.match("/1");
    expect(match).toMatchObject({ data: { g: owned } });
    expect(match.data?.g).not.toBe(owned);
    expect(
      router()
        .on(p, ({ data }) => data.g)
        .dispatch("/1"),
    ).not.toBe(owned);
  });

  it("gives every match its own data", () => {
    const r = router().on(Text, ({ data }) => data);
    expect(r.dispatch("/list/all/items")).not.toBe(
      r.dispatch("/list/all/items"),
    );
  });
});

describe("making urls with optional groups", () => {
  it("includes the groups that there is data for", () => {
    expect(Two.make({})).toEqual("/s/e");
    expect(Two.make({ l: { lang: "en" } })).toEqual("/s/en/e");
    expect(Two.make({ n: { n: 0 } })).toEqual("/s/0/e");
    expect(Two.make({ l: { lang: "fr" }, n: { n: 2 } })).toEqual("/s/fr/2/e");
    expect(Two.make({ l: undefined, n: { n: 2 } })).toEqual("/s/2/e");
    expect(Child.make({ page: 1 })).toEqual("/docs/page/1");
    expect(Child.make({ page: 1, locale: { lang: "en" } })).toEqual(
      "/en/docs/page/1",
    );
  });

  it("includes a group of text when it's true", () => {
    expect(Text.make({ all: true })).toEqual("/list/all/items");
    expect(Text.make({ all: false })).toEqual("/list/items");
    expect(OnlyGroup.make({ maybe: true })).toEqual("/some/thing");
    expect(OnlyGroup.make({})).toEqual("/");
  });

  it("ignores what the data inherits", () => {
    for (const p of [Inherited, InheritedData] as Path[]) {
      expect(p.make({})).toEqual("/a");
    }
    expect(Inherited.make({ toString: true })).toEqual("/a/all");
  });

  it("doesn't need data when all of it is optional", () => {
    expect(Two.make()).toEqual("/s/e");
    expect(OnlyGroup.make()).toEqual("/");
  });

  it("encodes text that is also the name of an object property", () => {
    expect(path("__proto__", "constructor").make(null)).toEqual(
      "/__proto__/constructor",
    );
  });

  it("round trips", () => {
    // ambiguous paths can't: they may match a different group
    for (const [name, p, input] of cases) {
      if (name.startsWith("ambiguous")) continue;
      const match = p.match(input);
      if (!match.ok) continue;
      expect(p.match(p.make(match.data))).toEqual({
        ...match,
        exact: true,
        rest: [],
      });
    }
  });
});

describe("optional()", () => {
  it("has a readable representation", () => {
    expect(Two.repr).toEqual("/s{l: /:lang(en|fr)}?{n: /:n[number]}?/e");
    expect(OnlyGroup.repr).toEqual("{maybe: /some/thing}?");
  });

  it("needs at least one segment", () => {
    expect(() => optional("empty", "/")).toThrow("has no segments");
  });
});
