---
name: add-widget
description: "Workflow for adding or changing a Foyer widget. For service widgets (src/widgets/TYPE) it points to the contributor guides in docs/src/content/docs/widgets/authoring, which cover the types, widget.ts metadata, proxy handlers, component, option whitelist, translations, tests and docs page, and adds what the guides leave out: checking that the widget fits, picking an existing widget to copy, grounding types in the real API, and what to report. For information widgets (src/components/widgets/TYPE, configured in the config file's widgets member), which the guides do not cover, it lists every step. Load before creating, extending or reviewing a widget."
metadata:
    version: "0.1.7"
---

# add-widget

## Service widgets

The guides in `docs/src/content/docs/widgets/authoring/` are the reference for every file a service widget touches. Read `tutorial.md`
end to end first; its closing checklist is the list of files to create or edit. Then read the guide for each part as
you write it:

| Part                                                            | Guide                                             |
| --------------------------------------------------------------- | ------------------------------------------------- |
| Rules every widget follows                                      | `getting-started.md`, "Service Widget Guidelines" |
| `types.ts`, `widget.ts`, mappings and placeholders              | `metadata.mdx`                                    |
| Choosing or writing a proxy handler                             | `proxies.mdx`                                     |
| `component.tsx`, `Container`, `Block`, fields, option whitelist | `component.md`                                    |
| `useWidgetAPI`                                                  | `api.md`                                          |
| Labels and number formats                                       | `translations.mdx`                                |
| Tests and test helpers                                          | `getting-started.md`, "Testing"                   |
| User docs page                                                  | `tutorial.md`, "Document the widget"              |

### 1. Check the fit

- The guidelines limit a widget to one row of at most 4 visible blocks and read-only API calls, and forbid exposing
  the refresh interval as a user-configurable option (a widget's own component may still hardcode a fixed
  `refreshInterval` in its `useWidgetAPI` call — many do, e.g. `src/widgets/releases/component.tsx` polls every 10
  minutes — the rule is against letting config override it). Tell the user before building something that breaks one
  of them.
- Look for an existing widget for the same service in `src/widgets/` and among the aliases in
  `src/widgets/widgets.ts` (entries such as `overseerr: seerr`). Extend that one instead of adding a second.

### 2. Ground the types in the real API

Build `types.ts` from the service's API documentation or a response the user provides, not from guesses. Pick the
fewest endpoints that yield the values shown, and note how the API authenticates: that decides the proxy handler.
When the docs leave the response shape unclear, ask the user for a sample response.

### 3. Copy the closest existing widget

| Widget                     | Shows                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/widgets/adguard/`     | Minimal: one endpoint, `genericProxyHandler` referenced straight from `widget.ts` (no `proxy.ts`), Basic auth, `widget.test.ts` and `component.test.tsx` |
| `src/widgets/arcane/`      | An option in the endpoint (`{env}`), `withWidgetFields`, `map`, the credentialed handler                                                                 |
| `src/widgets/npm/`         | Custom proxy that logs in and caches a token                                                                                                             |
| `src/widgets/uptimerobot/` | A `POST` mapping that the component sends itself                                                                                                         |
| `src/widgets/emby/`        | `segments` in an endpoint                                                                                                                                |
| `src/widgets/komodo/`      | Custom proxy that sends an object `body` from the mapping                                                                                                |

For an API key in a header, search `src/utils/proxy/handlers/credentialed.ts` for an existing widget type with the
same scheme before writing anything custom.

### 4. Build and verify

Work through the tutorial's checklist. Run the widget's own tests with `pnpm exec vitest run src/widgets/<type>`
while iterating, then the repo checks and the docs build.

### 5. Report

List the files created and changed, the upstream endpoints the widget calls, the default and allowed fields, and the
options users can set. Say plainly that the widget was not tried against a live instance unless the user ran it.

## Information widgets

These are configured in the `widgets` member of the config file, rendered in the header bar, and receive `options` instead of `service`. The
contributor guides do not cover them.

1. Component in `src/components/widgets/<type>/`, for example `glances/glances.tsx`. Type the props with
   `InfoWidgetProps<O>` from `src/components/widgets/widget/types.ts`, where `O` extends `InfoWidgetBaseOptions`.
   Build the UI from the shared pieces in `src/components/widgets/widget/`, such as `container`,
   `primary_text`, `secondary_text`, `widget_icon`, `resources` and `raw`.
2. Register it in `widgetMappings` in `src/components/widgets/widget.tsx`.
3. When it needs credentials or server-side work, add `src/app/api/widgets/<type>/route.ts` and `handler.ts`. The
   handler reads the private options with `getPrivateWidgetOptions(type, index)` from
   `src/utils/config/widget-helpers.ts`; `src/app/api/widgets/glances/handler.ts` is an example.
4. Strings in `public/locales/en/common.json`, tests next to each file.
5. Docs page in `docs/src/content/docs/widgets/info/<type>.md` and a link to it in the list in
   `docs/src/content/docs/widgets/info/index.md`. The sidebar lists every page in that folder by itself.
