import { BrowserHistory } from "@micro-router/history";
import {
  createContext,
  type FC,
  type PropsWithChildren,
  useContext,
  useMemo,
} from "react";
import { type INavigator, Navigator } from "./navigator";

const NavigatorContext = createContext<INavigator | null>(null);
const WindowContext = createContext<Window | null>(null);

/**
 * Retrieve the navigator from the `<NavigatorProvider>`'s
 * react context.
 */
export const useNavigator = (): INavigator => {
  const navigator = useContext(NavigatorContext);
  if (!navigator) {
    throw new Error(
      "No navigator was provided. Provide one using <NavigatorProvider>.",
    );
  }
  return navigator;
};

/**
 * Retrieve the `Window` from `<NavigatorProvider>`, falling back to the global
 * `window`.
 */
export const useWindow = (): Window => useContext(WindowContext) ?? window;

export type NavigatorProviderProps = PropsWithChildren<{
  navigator?: INavigator;
  /**
   * The `Window` instance to use instead of the global `window` for all browser
   * APIs (such as `BrowserHistory` and `<Link>` origin checks).
   */
  window?: Window;
}>;

/**
 * Provides a navigator via a react context.
 *
 * You may provide your own navigator. If you do not, a navigator will be
 * constructed for you using `BrowserHistory`. A navigator can be shared
 * between providers, or used outside of react.
 *
 * You may also pass a `window` object to use instead of the global `window` for
 * all browser APIs (for example, when rendering into an iframe or popup).
 */
export const NavigatorProvider: FC<NavigatorProviderProps> = ({
  navigator,
  window: win,
  children,
}) => {
  const nav = useMemo(
    () => navigator ?? new Navigator(new BrowserHistory({ window: win })),
    [navigator, win],
  );
  return (
    <WindowContext.Provider value={win ?? null}>
      <NavigatorContext.Provider value={nav}>
        {children}
      </NavigatorContext.Provider>
    </WindowContext.Provider>
  );
};
