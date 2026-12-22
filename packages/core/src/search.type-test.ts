import type { ConstPath, DataOfPath, InputOfPath, Path } from "./definitions";
import { matchNumber } from "./number";
import { path } from "./path";
import { many, search, withDefault } from "./search";
import { matchString, string } from "./string";
import { matchEnum } from "./text";
import { type Equal, expectTrue } from "./type-test-helpers";

const Paging = search({ page: withDefault(matchNumber, 1) });
const Filters = search(Paging, { q: matchString, tag: many(matchString) });
type FiltersData = { page: number; q?: string; tag: string[] };
expectTrue<Equal<(typeof Filters)["_data"], FiltersData>>();

// @ts-expect-error the default must be one of the options
withDefault(matchEnum(["asc", "desc"]), "up");

const Users = path("users", Filters);
const User = path(Users, string("id"), Paging);
const Posts = path(User, "posts");
expectTrue<Equal<DataOfPath<typeof Users>, { search: FiltersData }>>();
expectTrue<
  Equal<DataOfPath<typeof User>, { id: string; search: { page: number } }>
>();
expectTrue<
  Equal<InputOfPath<typeof User>, { id: string; search?: { page?: number } }>
>();
// search params aren't composed
expectTrue<Equal<typeof Posts, Path<"/users/:id/posts", { id: string }>>>();
expectTrue<Equal<InputOfPath<typeof Posts>, { id: string }>>();

Users.make();
Users.make({ search: { page: 2 } });
User.make({ id: "1" });
// what was matched can always be made again
export const remake = (data: DataOfPath<typeof User>) => User.make(data);
// @ts-expect-error `id` is required
User.make({ search: { page: 2 } });
// @ts-expect-error `nope` isn't a param
Users.make({ search: { nope: 2 } });
// @ts-expect-error `Posts` has no search params
Posts.make({ id: "1", search: { page: 2 } });

export const anyPaths: Path[] = [Users, User, Posts, path(Paging)];
// @ts-expect-error `Users` has data
export const constPath: ConstPath = Users;

// @ts-expect-error search params must come last
path("users", Paging, "x");

type Duplicate<K extends string> = {
  [k in `Duplicate path data key: ${K}`]: never;
};
const clash = path(string("search"), Paging);
expectTrue<Equal<DataOfPath<typeof clash>, Duplicate<"search">>>();
// fine without search params, or when composed
const fine = path(clash, "x");
expectTrue<Equal<DataOfPath<typeof fine>, { search: string }>>();
