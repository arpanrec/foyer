---
title: API Guide
description: Get comfortable with making API calls from inside your widget.
---

Foyer provides the `useWidgetAPI` hook to help you fetch data from an API. This hook ensures that the data is fetched through the Foyer proxy, which keeps credentials on the server.

Here is an example of how the `useWidgetAPI` hook looks:

```jsx title="Fetch data from the stats endpoint"
import useWidgetAPI from "utils/proxy/use-widget-api";

export default function Component({ service }) {
  const { widget } = service;
  const { data, error } = useWidgetAPI(widget, "stats");
}
```

## `useWidgetAPI`

`useWidgetAPI` takes these arguments:

- `widget`: The widget configuration from the `service` prop.
- `endpoint`: The name of the endpoint to fetch data from.
- `params`: An optional object containing query parameters to pass to the API.
- `swrConfig`: An optional [SWR configuration](https://swr.vercel.app/docs/api#options) object, for example to set `refreshInterval`.

The hook returns `{ data, error, mutate }`. `data` is the response body once the request succeeds and `undefined` while it loads. When the proxy answers with an `{ error }` body, for example after an upstream HTTP error, that error is returned as `error`.

### `widget`

The `widget` argument is the widget's configuration from the `service` prop (`service.widget`). The hook only uses its service group, service name and index to tell the server which widget to call. The server then loads the full configuration, with credentials, itself. The browser never receives them.

### `endpoint`

The `endpoint` argument is the name of the endpoint to fetch data from. This is [defined in the widget metadata object](/widgets/authoring/metadata/#endpoint). The `useWidgetAPI` hook uses this argument to determine which endpoint to fetch data from.

If no endpoint is provided, the `useWidgetAPI` hook will call the API endpoint defined in the widget metadata object directly.

An empty string skips the request. Use it to wait until a required option is set:

```jsx
const { data, error } = useWidgetAPI(widget, widget.env ? "stats" : "");
```

The hook always sends `GET`. For an endpoint whose mapping sets another method, see [`method`](/widgets/authoring/metadata/#method).

### `params`

The `params` argument is an optional object containing query parameters to pass to the API. This is useful for filtering data or passing additional information to the API. This object is passed directly to the API endpoint as query parameters.

Here is an example of how to use the `params` argument:

```jsx title="Fetch data from the stats endpoint with query parameters"
import useWidgetAPI from "utils/proxy/use-widget-api";

export default function Component({ service }) {
  const { widget } = service;
  const { data, error } = useWidgetAPI(widget, "stats", { start: "2021-01-01", end: "2021-12-31" });
}
```

The `params` must be [whitelisted in the widget metadata object](/widgets/authoring/metadata/#params). This is done to prevent arbitrary query parameters from being passed to the API.

### Refreshing

By default SWR uses its own refresh behavior. To poll an endpoint on an interval, set `refreshInterval` (in milliseconds) either as a key on `params` or in the fourth `swrConfig` argument:

```jsx
const { data, error } = useWidgetAPI(widget, "stats", { refreshInterval: 60000 });
// or, when there are no other params:
const { data, error } = useWidgetAPI(widget, "stats", undefined, { refreshInterval: 60000 });
```

`useWidgetAPI` and any other `useSWR` call in a hidden service card are paused: they start no request and do not poll. A card is hidden when its service group is collapsed or when it sits more than about 300 pixels outside the visible part of the page. The last data stays available, and the hook revalidates when the card is shown again.

Regaining tab focus revalidates the remaining hooks at most once a minute.
