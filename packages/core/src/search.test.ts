import { describe, expect, it } from "vitest";
import { codec } from "./codec";
import { matchNumber } from "./number";
import { optional } from "./optional";
import { path } from "./path";
import { many, search, withDefault } from "./search";
import { matchString, string } from "./string";
import { matchEnum } from "./text";
import { url } from "./url";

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

describe("url", () => {
  const UsersPath = path("users");
  const Users = url(UsersPath, Paging);
  const User = url(path(UsersPath, string("id")), Paging);

  it("makes a path with its search params", () => {
    expect(Users.make()).toEqual("/users");
    expect(Users.make({ search: { page: 2 } })).toEqual("/users?page=2");
    expect(User.make({ id: "a?b", search: { page: 2 } })).toEqual(
      "/users/a%3Fb?page=2",
    );
  });

  it("matches a path with its search params", () => {
    expect(Users.match("/users?page=2#x?y")).toMatchObject({
      ok: true,
      exact: true,
      data: { search: { page: 2 } },
    });
    expect(User.match("/users/1#?page=2").data).toEqual({
      id: "1",
      search: { page: 1 },
    });
    expect(Users.match("/users/1?page=2")).toMatchObject({
      exact: false,
      rest: ["1"],
    });
  });

  it("only fails to match because of the path", () => {
    expect(Users.match("/users?page=zzz").data).toEqual({
      search: { page: 1 },
    });
    expect(Users.match("/other?page=1")).toEqual({ ok: false });
  });

  it("works with optional groups", () => {
    const Docs = url(path(optional("draft", "draft"), "docs"), Paging);
    const data = { draft: true, search: { page: 2 } };
    expect(Docs.make(data)).toEqual("/draft/docs?page=2");
    expect(Docs.match("/draft/docs?page=2").data).toEqual(data);
  });

  it("has a readable representation", () => {
    expect(url(UsersPath, Filters).repr).toEqual("/users?page&q&sort&tag&max");
  });
});
