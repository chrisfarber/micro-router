/** What optional groups cost; see `optional-suite.ts`. */
import { bench, do_not_optimize, group, run, summary } from "mitata";
import { makeSingle, makeSuites, requests } from "./optional-suite.ts";

const suites = makeSuites();
const single = makeSingle();

group("construct the paths and router", () => {
  summary(() => {
    for (const { name, build } of suites) {
      bench(name, () => {
        do_not_optimize(build());
      });
    }
  });
});

for (const { label, url } of requests) {
  group(`dispatch: ${label}`, () => {
    summary(() => {
      for (const { name, dispatch } of suites) {
        bench(name, () => {
          do_not_optimize(dispatch(url));
        });
      }
    });
  });
}

group("path.match()", () => {
  for (const { label, path, url } of single) {
    bench(label, () => {
      do_not_optimize(path.match(url));
    });
  }
});

group("path.make()", () => {
  for (const { label, path, data } of single) {
    bench(label, () => {
      do_not_optimize(path.make(data));
    });
  }
});

await run();
