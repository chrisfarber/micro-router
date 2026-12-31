import {
  BrowserHistory,
  type History,
  type Location,
  MemoryHistory,
} from "@micro-router/history";
import { useState } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, onTestFinished } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { useLocation } from "./hooks";
import { Link } from "./link";
import { Navigator } from "./navigator";
import { NavigatorProvider, useNavigator } from "./provider";

/** A memory history that counts its observers. */
class CountingHistory extends MemoryHistory {
  active = 0;
  override observe(handler: (l: Location) => void) {
    this.active += 1;
    const stop = super.observe(handler);
    return () => {
      this.active -= 1;
      stop();
    };
  }
}

const ShowPath = ({ name }: { name: string }) => (
  <p>
    {name}: {useLocation().pathname}
  </p>
);

describe("NavigatorProvider", () => {
  it("lets go of the history once nothing under it is listening", async () => {
    const history = new CountingHistory();
    const navigator = new Navigator(history);

    const page = await render(
      <NavigatorProvider navigator={navigator}>
        <ShowPath name="Here" />
      </NavigatorProvider>,
    );
    expect(history.active).toBe(1);

    await page.unmount();
    expect(history.active).toBe(0);
  });

  it("keeps a shared navigator working after another provider unmounts", async () => {
    const history = new CountingHistory();
    const navigator = new Navigator(history);
    navigator.push("/a");
    navigator.push("/b");

    const Toggle = () => {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button
            onClick={() => {
              setShown(false);
            }}
          >
            Hide
          </button>
          {shown && (
            <NavigatorProvider navigator={navigator}>
              <ShowPath name="Hidden" />
            </NavigatorProvider>
          )}
        </>
      );
    };
    const page = await render(
      <>
        <NavigatorProvider navigator={navigator}>
          <ShowPath name="Kept" />
        </NavigatorProvider>
        <Toggle />
      </>,
    );

    await userEvent.click(page.getByRole("button", { name: "Hide" }));
    await expect.element(page.getByText("Hidden: /b")).not.toBeInTheDocument();
    history.go(-1);
    await expect.element(page.getByText("Kept: /a")).toBeVisible();
  });

  it("uses the provided window for BrowserHistory and Link", async () => {
    const iframe = document.createElement("iframe");
    iframe.src = window.location.origin + "/iframe-provider-test";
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
    const iframeDoc = iframe.contentDocument;
    if (!iframeWin || !iframeDoc) throw new Error("iframe has no window");

    const parentHrefBefore = window.location.href;
    let interceptedBlank: boolean | null = null;
    const blankListener = (e: MouseEvent) => {
      interceptedBlank = e.defaultPrevented;
      e.preventDefault();
    };
    iframeWin.addEventListener("click", blankListener);
    onTestFinished(() => {
      iframeWin.removeEventListener("click", blankListener);
    });

    const IframeApp = () => {
      const loc = useLocation();
      const nav = useNavigator();
      return createPortal(
        <div>
          <p data-testid="path">
            {loc.pathname} | {JSON.stringify(loc.state)}
          </p>
          <Link to="/iframe-next" state={{ from: "iframe" }}>
            Next
          </Link>
          <Link to="/external-tab" target="_blank">
            New tab
          </Link>
          <button
            onClick={() => {
              nav.back();
            }}
          >
            Back
          </button>
        </div>,
        iframeDoc.body,
      );
    };

    await render(
      <NavigatorProvider window={iframeWin}>
        <IframeApp />
      </NavigatorProvider>,
    );

    const nextLink = iframeDoc.querySelector<HTMLAnchorElement>(
      'a[href="/iframe-next"]',
    );
    if (!nextLink) throw new Error("Next link not found in iframe");
    const pathText = iframeDoc.querySelector<HTMLElement>(
      '[data-testid="path"]',
    );
    const backButton = iframeDoc.querySelector<HTMLButtonElement>("button");
    if (!pathText || !backButton) {
      throw new Error("Path or Back button not found in iframe");
    }

    expect(nextLink.getAttribute("aria-current")).toBeNull();
    nextLink.click();

    await expect.poll(() => iframeWin.location.pathname).toBe("/iframe-next");
    expect(iframeWin.history.state).toEqual({ from: "iframe" });
    expect(window.location.href).toBe(parentHrefBefore);
    await expect.poll(() => nextLink.getAttribute("aria-current")).toBe("page");
    await expect
      .poll(() => pathText.textContent)
      .toBe('/iframe-next | {"from":"iframe"}');

    const blankLink = iframeDoc.querySelector<HTMLAnchorElement>(
      'a[href="/external-tab"]',
    );
    if (!blankLink) throw new Error("Blank link not found in iframe");

    blankLink.click();
    expect(interceptedBlank).toBe(false);
    expect(iframeWin.location.pathname).toBe("/iframe-next");
    expect(window.location.href).toBe(parentHrefBefore);

    backButton.click();
    await expect
      .poll(() => iframeWin.location.pathname)
      .toBe("/iframe-provider-test");
    await expect
      .poll(() => pathText.textContent)
      .toBe("/iframe-provider-test | null");
  });

  it("reads the origin from a custom BrowserHistory navigator without a window prop", async () => {
    const iframe = document.createElement("iframe");
    iframe.src = window.location.origin + "/iframe-navigator-test";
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
    const iframeDoc = iframe.contentDocument;
    if (!iframeWin || !iframeDoc) throw new Error("iframe has no window");

    const nav = new Navigator(new BrowserHistory({ window: iframeWin }));
    const parentHrefBefore = window.location.href;

    const IframeApp = () =>
      createPortal(
        <Link to={`${iframeWin.location.origin}/from-nav`} state={{ ok: true }}>
          Go
        </Link>,
        iframeDoc.body,
      );

    await render(
      <NavigatorProvider navigator={nav}>
        <IframeApp />
      </NavigatorProvider>,
    );

    const link = iframeDoc.querySelector<HTMLAnchorElement>("a");
    if (!link) throw new Error("Link not found in iframe");
    link.click();

    await expect.poll(() => iframeWin.location.pathname).toBe("/from-nav");
    expect(iframeWin.history.state).toEqual({ ok: true });
    expect(window.location.href).toBe(parentHrefBefore);
    await expect.poll(() => link.getAttribute("aria-current")).toBe("page");
  });

  it("prefers history.origin over window.location.origin for interception and aria-current", async () => {
    const backing = new MemoryHistory();
    backing.replace("/here");
    const customHistory: History = {
      get location() {
        return backing.location;
      },
      get length() {
        return backing.length;
      },
      origin: "https://other.example",
      get scrollRestoration() {
        return backing.scrollRestoration;
      },
      set scrollRestoration(value) {
        backing.scrollRestoration = value;
      },
      observe: handler => backing.observe(handler),
      go: delta => {
        backing.go(delta);
      },
      back: () => {
        backing.back();
      },
      forward: () => {
        backing.forward();
      },
      push: (target, state) => {
        backing.push(target, state);
      },
      replace: (target, state) => {
        backing.replace(target, state);
      },
    };
    const nav = new Navigator(customHistory);
    const intercepted: boolean[] = [];

    const page = await render(
      <div
        onClick={e => {
          intercepted.push(e.defaultPrevented);
          e.preventDefault();
        }}
      >
        <NavigatorProvider navigator={nav}>
          <Link to="https://other.example/here">Custom current</Link>
          <Link to={`${window.location.origin}/here`}>Host current</Link>
          <Link to="https://other.example/next">Custom next</Link>
          <Link to={`${window.location.origin}/host-next`}>Host next</Link>
        </NavigatorProvider>
      </div>,
    );

    expect(
      page
        .getByRole("link", { name: "Custom current" })
        .element()
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      page
        .getByRole("link", { name: "Host current" })
        .element()
        .getAttribute("aria-current"),
    ).toBeNull();

    page
      .getByRole("link", { name: "Custom next" })
      .element()
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    expect(intercepted).toEqual([true]);
    expect(nav.location.pathname).toBe("/next");

    page
      .getByRole("link", { name: "Host next" })
      .element()
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    expect(intercepted).toEqual([true, false]);
    expect(nav.location.pathname).toBe("/next");
  });
});
