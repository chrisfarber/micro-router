/**
 * The same urls routed two ways: by paths with optional groups, and by a
 * separate path for each combination, as they'd be written without groups.
 * The difference between them is what groups cost.
 *
 * This only uses the library and has no Node dependencies, so that it can also
 * run in Fastly Compute.
 */
import {
  type Path,
  number,
  optional,
  path,
  router,
  string,
  textEnum,
} from "@micro-router/core";

const lang = textEnum({ key: "lang", options: ["en", "fr", "de"] });

/** An app where every page can have a locale, and some have a page number. */
const pages = (Root: Path) => {
  const Users = path(Root, "users");
  const User = path(Users, string("userId"));
  const Posts = path(User, "posts");
  return {
    Root,
    About: path(Root, "about"),
    Users,
    User,
    Posts,
    Post: path(Posts, string("postId")),
  };
};

export const definePaths = {
  grouped: (): Path[] => {
    const app = pages(path(optional("locale", lang)));
    return [
      ...Object.values({ ...app, Posts: null }).filter(p => p !== null),
      path(app.Posts, optional("page", "page", number("n"))),
    ];
  },
  separate: (): Path[] =>
    [path(), path(lang)].flatMap(root => {
      const app = pages(root);
      return [...Object.values(app), path(app.Posts, "page", number("n"))];
    }),
};

type Suite = keyof typeof definePaths;

const buildRouter = (paths: Path[]) => {
  const r = router<unknown>();
  for (const p of paths) r.on(p, match => match);
  return r;
};

export const requests = [
  { label: "static, no group", url: "/about" },
  { label: "static, locale", url: "/fr/about" },
  { label: "dynamic, no group", url: "/users/u1/posts/p1" },
  { label: "dynamic, locale", url: "/fr/users/u1/posts/p1" },
  { label: "dynamic, page", url: "/users/u1/posts/page/2" },
  { label: "dynamic, both", url: "/fr/users/u1/posts/page/2" },
  { label: "no match", url: "/fr/users/u1/likes" },
];

const suite = (name: Suite) => {
  const paths = definePaths[name]();
  const r = buildRouter(paths);
  for (const { label, url } of requests) {
    const matched = r.dispatch(url) !== null;
    if (matched !== (label !== "no match")) {
      throw new Error(`${name}: ${label}: unexpected result for ${url}`);
    }
  }
  return {
    name,
    build: () => buildRouter(definePaths[name]()),
    dispatch: (url: string) => r.dispatch(url),
  };
};

export const makeSuites = () => [suite("separate"), suite("grouped")];

// One path on its own: `match()` tries each of its variants, best first.
const Plain = path("users", string("userId"), "posts");
const One = path(optional("locale", lang), Plain);
const Two = path(One, optional("page", "page", number("n")));
export const makeSingle = () =>
  [
    { label: "no groups", path: Plain as Path, data: { userId: "u1" } },
    { label: "1 group, missing", path: One as Path, data: { userId: "u1" } },
    {
      label: "1 group, present",
      path: One as Path,
      data: { userId: "u1", locale: { lang: "fr" } },
    },
    { label: "2 groups, missing", path: Two as Path, data: { userId: "u1" } },
    {
      label: "2 groups, present",
      path: Two as Path,
      data: { userId: "u1", locale: { lang: "fr" }, page: { n: 2 } },
    },
  ].map(c => ({ ...c, url: c.path.make(c.data) }));
