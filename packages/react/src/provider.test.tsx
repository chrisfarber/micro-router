import { type Location, MemoryHistory } from "@micro-router/history";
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

    expect(nextLink.getAttribute("aria-current")).toBeNull();
    nextLink.click();

    await expect.poll(() => iframeWin.location.pathname).toBe("/iframe-next");
    expect(iframeWin.history.state).toEqual({ from: "iframe" });
    expect(window.location.href).toBe(parentHrefBefore);
    await expect.poll(() => nextLink.getAttribute("aria-current")).toBe("page");

    const blankLink = iframeDoc.querySelector<HTMLAnchorElement>(
      'a[href="/external-tab"]',
    );
    if (!blankLink) throw new Error("Blank link not found in iframe");

    blankLink.click();
    expect(interceptedBlank).toBe(false);
    expect(iframeWin.location.pathname).toBe("/iframe-next");
    expect(window.location.href).toBe(parentHrefBefore);
  });
});
