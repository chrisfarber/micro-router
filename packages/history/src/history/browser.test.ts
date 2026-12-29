import { afterEach, describe, expect, it, onTestFinished } from "vitest";
import { BrowserHistory } from "./browser";

describe("BrowserHistory", () => {
  const original = window.location.href;
  afterEach(() => {
    window.history.replaceState(null, "", original);
  });

  const observed = (history: BrowserHistory) => {
    const seen: string[] = [];
    const stop = history.observe(l => {
      seen.push(l.pathname + l.hash);
    });
    onTestFinished(stop);
    return seen;
  };

  /**
   * Waits for the `hashchange` to `hash`. The browser fires it after the
   * navigation, so this gives any late `popstate` a chance to arrive before we
   * check what was reported.
   */
  const hashchanges = () => {
    const hashes: string[] = [];
    const listener = (e: HashChangeEvent) => {
      hashes.push(new URL(e.newURL).hash);
    };
    window.addEventListener("hashchange", listener);
    onTestFinished(() => {
      window.removeEventListener("hashchange", listener);
    });
    return async (hash: string) => {
      await expect.poll(() => hashes).toContain(hash);
      await new Promise(resolve => setTimeout(resolve, 50));
    };
  };

  it("does not report its own pushes and replaces, even of a hash", async () => {
    const history = new BrowserHistory();
    const seen = observed(history);
    const settled = hashchanges();

    history.push("#one");
    history.replace("#two");
    history.push("#two");
    history.push("/elsewhere");
    history.replace("/elsewhere#three");
    expect(window.location.pathname + window.location.hash).toBe(
      "/elsewhere#three",
    );
    await settled("#two");
    expect(seen).toEqual([]);
  });

  it("reports a hash navigation it didn't make, once", async () => {
    const history = new BrowserHistory();
    const seen = observed(history);
    const settled = hashchanges();

    const anchor = document.createElement("a");
    anchor.href = "#section";
    document.body.append(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
    }
    await settled("#section");
    expect(seen).toEqual([window.location.pathname + "#section"]);
  });

  it("reports a hash navigation made by another BrowserHistory", async () => {
    const history = new BrowserHistory();
    const seen = observed(history);
    const settled = hashchanges();

    new BrowserHistory().push("#section");
    await settled("#section");
    expect(seen).toEqual([window.location.pathname + "#section"]);
  });

  it("reports going back", async () => {
    const history = new BrowserHistory();
    const seen = observed(history);
    const here = window.location.pathname;

    history.push("#a");
    history.push("/elsewhere");
    history.go(-1);
    await expect.poll(() => seen).toEqual([here + "#a"]);
  });

  it("supports history state on push, replace, and back/forward", async () => {
    const history = new BrowserHistory();
    const seenStates: unknown[] = [];
    const stop = history.observe(l => {
      seenStates.push(l.state);
    });
    onTestFinished(stop);

    history.push("/first", { step: 1 });
    expect(history.location.state).toEqual({ step: 1 });
    expect(window.history.state).toEqual({ step: 1 });

    history.push("/second", { step: 2 });
    expect(history.location.state).toEqual({ step: 2 });

    history.replace("/second-replaced", { step: 2.5 });
    expect(history.location.state).toEqual({ step: 2.5 });

    history.back();
    await expect.poll(() => seenStates).toEqual([{ step: 1 }]);
    expect(history.location.state).toEqual({ step: 1 });

    history.forward();
    await expect.poll(() => seenStates).toEqual([{ step: 1 }, { step: 2.5 }]);
    expect(history.location.state).toEqual({ step: 2.5 });
  });

  it("preserves state when navigating to a hash of the current page", () => {
    const history = new BrowserHistory();
    history.push("#with-state", { section: "a" });
    expect(history.location.hash).toBe("#with-state");
    expect(history.location.state).toEqual({ section: "a" });

    history.replace("#with-state-2", { section: "b" });
    expect(history.location.hash).toBe("#with-state-2");
    expect(history.location.state).toEqual({ section: "b" });
  });

  it("adds an entry when pushing the current hash with different state", async () => {
    const history = new BrowserHistory();
    history.push("/same-hash");
    history.push("#x", { n: 1 });
    const before = history.length;
    const seen: unknown[] = [];
    const stop = history.observe(l => {
      seen.push(l.state);
    });
    onTestFinished(stop);

    history.push("#x", { n: 2 });
    expect(history.length).toBe(before + 1);
    history.push("#x");
    expect(history.length).toBe(before + 2);
    expect(history.location.state).toBeNull();
    expect(seen).toEqual([]);

    history.back();
    await expect.poll(() => seen).toEqual([{ n: 2 }]);
    history.back();
    await expect.poll(() => seen).toEqual([{ n: 2 }, { n: 1 }]);
  });

  it("updates :target when navigating to a hash with state", () => {
    const history = new BrowserHistory();
    history.push("/target");
    for (const id of ["target-a", "target-b"]) {
      const el = document.createElement("div");
      el.id = id;
      document.body.append(el);
      onTestFinished(() => {
        el.remove();
      });
    }

    history.push("#target-a", { n: 1 });
    expect(document.querySelector(":target")?.id).toBe("target-a");
    history.replace("#target-b", { n: 2 });
    expect(document.querySelector(":target")?.id).toBe("target-b");
    expect(history.location.state).toEqual({ n: 2 });
  });

  it("doesn't navigate when the state can't be cloned", () => {
    const history = new BrowserHistory();
    history.push("/uncloneable#x", { n: 1 });
    const { length, location } = history;
    const state = () => 1;

    for (const target of ["#y", "/elsewhere"]) {
      expect(() => {
        history.push(target, state);
      }).toThrow();
      expect(() => {
        history.replace(target, state);
      }).toThrow();
      expect(history.location).toEqual(location);
      expect(history.length).toBe(length);
    }
  });

  it("exposes length and scrollRestoration", () => {
    const history = new BrowserHistory();
    const prevRestoration = window.history.scrollRestoration;
    onTestFinished(() => {
      window.history.scrollRestoration = prevRestoration;
    });

    expect(history.length).toBe(window.history.length);
    history.scrollRestoration = "manual";
    expect(window.history.scrollRestoration).toBe("manual");
    expect(history.scrollRestoration).toBe("manual");
  });

  it("uses the provided window instead of the global window", async () => {
    const iframe = document.createElement("iframe");
    iframe.src = window.location.origin + "/iframe-test";
    document.body.append(iframe);
    onTestFinished(() => {
      iframe.remove();
    });
    await new Promise<void>(resolve => {
      iframe.addEventListener(
        "load",
        () => {
          resolve();
        },
        { once: true },
      );
    });

    const iframeWin = iframe.contentWindow;
    if (!iframeWin) throw new Error("iframe has no contentWindow");

    const parentHrefBefore = window.location.href;
    const history = new BrowserHistory({ window: iframeWin });
    const seen: { pathname: string; state: unknown }[] = [];
    const stop = history.observe(l => {
      seen.push({ pathname: l.pathname, state: l.state });
    });
    onTestFinished(stop);

    history.push("/in-iframe-1", { from: "iframe" });
    expect(history.location.pathname).toBe("/in-iframe-1");
    expect(history.location.state).toEqual({ from: "iframe" });
    expect(iframeWin.location.pathname).toBe("/in-iframe-1");
    expect(window.location.href).toBe(parentHrefBefore);

    history.push("/in-iframe-2", { n: 2 });
    expect(iframeWin.location.pathname).toBe("/in-iframe-2");

    history.back();
    await expect
      .poll(() => seen)
      .toEqual([{ pathname: "/in-iframe-1", state: { from: "iframe" } }]);
    expect(window.location.href).toBe(parentHrefBefore);
  });
});
