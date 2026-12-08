import { Disclosure } from "@headlessui/react";
import { useContext } from "react";
import LazyPanel from "components/lazy-panel";
import { WidgetVisibilityContext } from "utils/contexts/widget-visibility";

/**
 * A Disclosure.Panel for a collapsible group. Its children mount the first time the group opens, and while the
 * group is closed every widget below it stops fetching and polling.
 */
export default function LazyDisclosurePanel({ open, children, ...panelProps }) {
  const parentVisible = useContext(WidgetVisibilityContext);

  return (
    <Disclosure.Panel {...panelProps}>
      <WidgetVisibilityContext.Provider value={parentVisible && open}>
        <LazyPanel open={open}>{children}</LazyPanel>
      </WidgetVisibilityContext.Provider>
    </Disclosure.Panel>
  );
}
