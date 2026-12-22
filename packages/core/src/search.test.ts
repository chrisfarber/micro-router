import { describe, expect, it } from "vitest";
import { codec } from "./codec";
import { matchNumber } from "./number";
import type { Path } from "./definitions";
import { optional } from "./optional";
import { path } from "./path";
import { router } from "./router";
import { many, search, withDefault } from "./search";
import { matchString, string } from "./string";
import { matchEnum } from "./text";

const Paging = search({ page: withDefault(matchNumber, 1) });
const Filters = search(Paging, {
  q: matchString,
  sort: withDefault(matchEnum(["name", "age"]), "name"),
  tag: many(matchString),
  max: matchNumber,
});
const none = { page: 1, sort: "name" as const, tag: [] };

describe("search", () => {
  it.each([
    ["", none],
    ["?", none],
    ["?q=a+b%26c", { ...none, q: "a b&c" }],
    ["q=x", { ...none, q: "x" }],
    ["?q=", { ...none, q: "" }],
    ["?page=3&sort=AGE&max=0", { ...none, page: 3, sort: "age", max: 0 }],
    ["?tag=a&tag=&tag=b", { ...none, tag: ["a", "", "b"] }],
    ["?q=first&q=second", { ...none, q: "first" }],
    ["?page=x&sort=up&max=", none],
    ["?utm_source=mail", none],
    ["?q=%E0%A4%A", { ...none, q: expect.any(String) as string }],
  ])("parses %j", (query, expected) => {
    const data = Filters.parse(query);
    expect(data).toEqual(expected);
    expect(Object.keys(data).sort()).toEqual(Object.keys(expected).sort());
  });

  it("makes a canonical query", () => {
    expect(Filters.make()).toEqual("");
    expect(Filters.make({ page: 1, sort: "name", tag: [] })).toEqual("");
    expect(Filters.make({ q: undefined })).toEqual("");
    expect(Filters.make({ tag: ["a", "b"], q: "x&y=z#", page: 2 })).toEqual(
      "?page=2&q=x%26y%3Dz%23&tag=a&tag=b",
    );
  });

  it("round trips", () => {
    const data = { ...none, q: "é+ %20&", tag: ["", "a=b"], max: -1.5 };
    expect(Filters.parse(Filters.make(data))).toEqual(data);
  });

  it("drops the invalid values of a repeated param", () => {
    const Ids = search({ id: many(matchNumber) });
    expect(Ids.parse("?id=1&id=x&id=3")).toEqual({ id: [1, 3] });
  });

  it("compares defaults as text", () => {
    const day = codec<Date>(
      text => ({ ok: true, data: new Date(text) }),
      date => date.toISOString().slice(0, 10),
    );
    const Since = search({ since: withDefault(day, new Date("2026-01-01")) });
    expect(Since.make({ since: new Date("2026-01-01") })).toEqual("");
    expect(Since.make({ since: new Date("2026-01-02") })).toEqual(
      "?since=2026-01-02",
    );
  });

  it("supports keys that are also object properties", () => {
    const Odd = search({ ["__proto__"]: matchString, toString: matchString });
    expect(Odd.make({})).toEqual("");
    const data = Odd.parse("?__proto__=a&toString=b");
    expect(Object.entries(data)).toEqual([
      ["__proto__", "a"],
      ["toString", "b"],
    ]);
    expect(Odd.make(data)).toEqual("?__proto__=a&toString=b");
  });

  it("rejects duplicate keys", () => {
    expect(() => search(Paging, { page: matchNumber })).toThrow(
      'duplicate search param: "page"',
    );
  });
});

describe("a path with search params", () => {
  const Users = path("users", Paging);
  const User = path(Users, string("id"), Paging);

  it("makes urls with a query", () => {
    expect(Users.make()).toEqual("/users");
    expect(Users.make({ search: { page: 2 } })).toEqual("/users?page=2");
    expect(User.make({ id: "a?b", search: { page: 2 } })).toEqual(
      "/users/a%3Fb?page=2",
    );
    expect(path(Paging).make({ search: { page: 2 } })).toEqual("/?page=2");
  });

  it("isn't composed into other paths", () => {
    const Posts = path(User, "posts");
    expect(Posts.search).toBeNull();
    expect(path(Users).search).toBeNull();
    expect(Posts.match("/users/1/posts?page=2").data).toEqual({ id: "1" });
  });

  const Docs = path(optional("draft", "draft"), "docs", Paging);
  it.each([
    ["/users?page=2#x?y", Users, { search: { page: 2 } }],
    ["/users/1#?page=2", User, { id: "1", search: { page: 1 } }],
    ["/users/a%3Fb?page=2", User, { id: "a?b", search: { page: 2 } }],
    ["/users/?page=zzz", Users, { search: { page: 1 } }],
    ["/draft/docs?page=2", Docs, { draft: true, search: { page: 2 } }],
    ["?page=2", path(Paging), { search: { page: 2 } }],
    ["/plain?page=2#x", path("plain"), null],
  ])("matches and routes %s", (input, p: Path, data) => {
    expect(p.match(input)).toMatchObject({ ok: true, exact: true, data });
    const get = (match: { data: unknown }) => match.data;
    expect(router().on(p, get).exhaustive().dispatch(input)).toEqual(data);
    expect(router().onPrefix(p, get).exhaustive().dispatch(input)).toEqual(
      data,
    );
  });

  it("doesn't match because of its params", () => {
    expect(Users.match("/other?page=1")).toEqual({ ok: false });
    expect(Users.match("/users/1?page=2")).toMatchObject({
      exact: false,
      rest: ["1"],
    });
  });

  it("gives the router's default handler the whole input", () => {
    const r = router().default(input => input);
    expect(r.dispatch("/x?page=1#y")).toEqual("/x?page=1#y");
  });
});
