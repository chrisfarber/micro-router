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

export type NavigatorProviderProps = PropsWithChildren<
  | {
      navigator?: INavigator;
      window?: never;
    }
  | {
      navigator?: never;
      /**
       * The `Window` instance to use instead of the global `window` when
       * constructing the default `BrowserHistory` (for example, when rendering
       * into an iframe or popup).
       */
      window?: Window;
    }
>;

/**
 * Provides a navigator via a react context.
 *
 * You may provide your own navigator. If you do not, a navigator will be
 * constructed for you using `BrowserHistory`. A navigator can be shared
 * between providers, or used outside of react.
 *
 * When letting `<NavigatorProvider>` construct the default navigator, you may
 * pass a `window` object to use instead of the global `window` (for example,
 * when rendering into an iframe or popup). If you construct your own
 * `BrowserHistory({ window })` and pass its `navigator`, `<Link>` reads the
 * origin from that navigator automatically.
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
    <NavigatorContext.Provider value={nav}>
      {children}
    </NavigatorContext.Provider>
  );
};
