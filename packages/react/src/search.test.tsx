import {
  many,
  matchNumber,
  matchString,
  path,
  search,
  string,
  withDefault,
} from "@micro-router/core";
import { describe, expect, it } from "vitest";
import { useLocation, useSearch } from "./hooks";
import { Link } from "./link";
import type { INavigator } from "./navigator";
import { match, route, routeSwitch, type RouteProps } from "./route";
import { renderWithNavigator } from "./test-helpers";

const Paging = search({ page: withDefault(matchNumber, 1) });
const Scope = search({ workspace: matchString, tag: many(matchString) });
const Users = path("users", Paging);
const User = path(Users, string("id"), Paging);

// Lets a test wait for each navigation to render, so that they aren't batched.
const LocationProbe = () => {
  const { pathname, search, hash } = useLocation();
  return <p>At {pathname + search + hash}</p>;
};

describe("useSearch", () => {
  it("only re-renders when its own params change", async () => {
    const seen: unknown[] = [];
    const Workspace = () => {
      const data = useSearch(Scope);
      seen.push(data);
      return <p>Workspace {data.workspace ?? "none"}</p>;
    };
    // kept outside of the probe's re-renders
    const { page, navigator } = await renderWithNavigator(
      <>
        <Workspace />
        <LocationProbe />
      </>,
      "/a",
    );
    await expect.element(page.getByText("Workspace none")).toBeVisible();
    const goTo = async (target: string) => {
      navigator.push(target);
      await expect
        .element(page.getByText(`At ${target}`, { exact: true }))
        .toBeVisible();
    };
    await goTo("/a?workspace=x&tag=t");
    await expect.element(page.getByText("Workspace x")).toBeVisible();
    const renders = seen.length;
    await goTo("/b?page=2&tag=t&workspace=x");
    await goTo("/b?tag=t&workspace=x#hash");
    expect(seen).toHaveLength(renders);
    await goTo("/b");
    await expect.element(page.getByText("Workspace none")).toBeVisible();
  });
});

describe.each(["on its own", "in a routeSwitch"])(
  "a route with search params, %s",
  kind => {
    const setup = (target: string) => {
      const seen: unknown[] = [];
      const UserPage = route(User, ({ data }: RouteProps<typeof User>) => {
        seen.push(data);
        return (
          <h1>
            User {data.id}, page {data.search.page}
          </h1>
        );
      });
      const Page =
        kind === "on its own" ? UserPage : routeSwitch({ routes: [UserPage] });
      return renderWithNavigator(
        <>
          <Page />
          <LocationProbe />
        </>,
        target,
      ).then(rendered => ({ ...rendered, seen }));
    };

    it("receives search params, and updates when they change", async () => {
      const { page, navigator } = await setup("/users/a?page=2");
      await expect.element(page.getByText("User a, page 2")).toBeVisible();
      navigator.push(User, { id: "a", search: { page: 3 } });
      await expect.element(page.getByText("User a, page 3")).toBeVisible();
      navigator.push(User, { id: "a" });
      await expect.element(page.getByText("User a, page 1")).toBeVisible();
      navigator.push("/users/b?page=nope");
      await expect.element(page.getByText("User b, page 1")).toBeVisible();
    });

    it("keeps the same data when unrelated params change", async () => {
      const { page, navigator, seen } = await setup("/users/a?page=2");
      for (const target of [
        "/users/a?page=2&utm=x",
        "/users/a?page=2#hash",
        "/users/a?other=1&page=2",
      ]) {
        navigator.push(target);
        await expect.element(page.getByText(`At ${target}`)).toBeVisible();
      }
      expect(new Set(seen).size).toBe(1);
    });
  },
);

describe("routeSwitch with search params", () => {
  it("chooses by path, not by params, and falls back", async () => {
    const Routes = routeSwitch({
      routes: [
        match(User, ({ data, rest }) => (
          <p>
            {data.id} {data.search.page} {rest.join()}
          </p>
        )),
        route(path(Users, "me"), ({ data }) => <p>me {String(data)}</p>),
        route(Users, ({ data }) => <p>list {data.search.page}</p>),
      ],
      fallback: <p>nothing</p>,
    });
    const { page, navigator } = await renderWithNavigator(
      <Routes />,
      "/users?page=4",
    );
    await expect.element(page.getByText("list 4")).toBeVisible();
    navigator.push("/users/me?page=4");
    await expect.element(page.getByText("me null")).toBeVisible();
    navigator.push("/users/x/y?page=5");
    await expect.element(page.getByText("x 5 y")).toBeVisible();
    navigator.push("/?page=4");
    await expect.element(page.getByText("nothing")).toBeVisible();
  });
});

describe("Link with search params", () => {
  it("compares search params only when it was given some", async () => {
    const { page, navigator } = await renderWithNavigator(
      <>
        <Link to={Users}>Any</Link>
        <Link to={Users} data={{ search: { page: 1 } }}>
          First
        </Link>
        <Link to={Users} data={{ search: { page: 2 } }}>
          Second
        </Link>
      </>,
      "/users?utm=x",
    );
    const link = (name: string) => page.getByRole("link", { name });
    await expect.element(link("First")).toHaveAttribute("href", "/users");
    await expect
      .element(link("Second"))
      .toHaveAttribute("href", "/users?page=2");
    await expect.element(link("Any")).toHaveAttribute("aria-current");
    await expect.element(link("First")).toHaveAttribute("aria-current");
    await expect.element(link("Second")).not.toHaveAttribute("aria-current");

    await link("Second").click();
    expect(navigator.location.search).toEqual("?page=2");
    await expect.element(link("Second")).toHaveAttribute("aria-current");
    await expect.element(link("First")).not.toHaveAttribute("aria-current");
    await expect.element(link("Any")).toHaveAttribute("aria-current");
  });

  it("checks the types of its data", () => {
    // only type checked, never called
    const _calls = (nav: INavigator) => {
      nav.push(Users);
      nav.replace(Users, { search: { page: 2 } });
      // @ts-expect-error `id` is required
      nav.push(User, { search: { page: 2 } });
      // @ts-expect-error `page` is a number
      nav.push(Users, { search: { page: "2" } });
    };
    const links = [
      // @ts-expect-error `id` is required
      <Link key="missing" to={User} />,
      // @ts-expect-error `nope` isn't a param
      <Link key="unknown" to={Users} data={{ search: { nope: 1 } }} />,
    ];
    expect(links).toHaveLength(2);
  });
});
