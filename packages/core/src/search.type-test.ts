import { matchNumber } from "./number";
import { path } from "./path";
import { many, search, withDefault } from "./search";
import { matchString, string } from "./string";
import { matchEnum } from "./text";
import { type Equal, expectTrue } from "./type-test-helpers";
import { type DataOf, type InputOf, type Target, url } from "./url";

const Paging = search({ page: withDefault(matchNumber, 1) });
const Filters = search(Paging, { q: matchString, tag: many(matchString) });
type FiltersData = { page: number; q?: string; tag: string[] };
expectTrue<Equal<(typeof Filters)["_data"], FiltersData>>();

// @ts-expect-error the default must be one of the options
withDefault(matchEnum(["asc", "desc"]), "up");

const UsersPath = path("users");
const Users = url(UsersPath, Filters);
const User = url(path(UsersPath, string("id")), Paging);
expectTrue<Equal<DataOf<typeof Users>, { search: FiltersData }>>();
expectTrue<
  Equal<DataOf<typeof User>, { id: string; search: { page: number } }>
>();
expectTrue<
  Equal<InputOf<typeof User>, { id: string; search?: { page?: number } }>
>();
expectTrue<Equal<InputOf<typeof UsersPath>, null>>();

Users.make();
Users.make({ search: { page: 2 } });
User.make({ id: "1" });
// what was matched can always be made again
export const remake = (data: DataOf<typeof User>) => User.make(data);
// @ts-expect-error `id` is required
User.make({ search: { page: 2 } });
// @ts-expect-error `nope` isn't a param
Users.make({ search: { nope: 2 } });

export const targets: Target[] = [UsersPath, Users, User];

// @ts-expect-error a url can't be composed into a path
path(Users, "x");

type Duplicate<K extends string> = {
  [k in `Duplicate path data key: ${K}`]: never;
};
const clash = url(path(string("search")), Paging);
expectTrue<Equal<DataOf<typeof clash>, Duplicate<"search">>>();
