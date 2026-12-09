import classNames from "classnames";
import { Spinner } from "components/loading";
import { Suspense, useContext } from "react";
import { TabContext } from "utils/contexts/tab";

/**
 * Wraps the tabs and groups of the dashboard. While a tab switch is pending the old tab stays on screen, dimmed and
 * marked busy, and anything that suspends on first load shows one spinner for the whole dashboard.
 */
export default function TabContent({ children }) {
  const { isPending } = useContext(TabContext);

  return (
    <div aria-busy={isPending} className={classNames("flex flex-col transition-opacity", isPending && "opacity-60")}>
      <Suspense fallback={<Spinner className="m-8 mx-auto" />}>{children}</Suspense>
    </div>
  );
}
