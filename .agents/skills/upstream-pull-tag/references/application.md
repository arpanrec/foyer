# Porting the application

How to port upstream changes to the dashboard itself: source files, tests, API endpoints, widgets, the config, and
the repository files around them (`package.json`, the lockfile, locales, CI). Every upstream source file ends up
either ported into a TypeScript file or deleted from the working tree. Docs pages, `mkdocs.yml` and the docs site's
files are covered in [docs.md](docs.md).

## Contents

- [Where upstream files go](#where-upstream-files-go)
- [Converting JavaScript to TypeScript](#converting-javascript-to-typescript)
    - [Mechanical rules](#mechanical-rules)
    - [Pages Router to App Router](#pages-router-to-app-router)
    - [Porting an API endpoint](#porting-an-api-endpoint)
    - [Porting a widget file](#porting-a-widget-file)
    - [Porting a test](#porting-a-test)
- [New service widgets](#new-service-widgets)
- [YAML config](#yaml-config)
    - [Porting a loader](#porting-a-loader)
    - [Config behavior to keep](#config-behavior-to-keep)
- [Files Foyer owns](#files-foyer-owns)

## Where upstream files go

| Upstream                                                                   | Foyer                                                                                                            |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/pages/api/<p>.js`, `src/pages/api/<p>/index.js`                       | `src/app/api/<p>/handler.ts`, plus `route.ts` for a new endpoint                                                 |
| `src/__tests__/pages/api/<p>.test.js`                                      | `src/app/api/<p>/handler.test.ts`                                                                                |
| `src/pages/_app.jsx`                                                       | `src/app/providers.tsx`                                                                                          |
| `src/pages/_document.jsx`                                                  | `src/app/layout.tsx`                                                                                             |
| `src/pages/index.jsx`                                                      | `src/app/dashboard.tsx`; server-side data loading goes to `src/app/page.tsx` and `src/utils/config/dashboard.ts` |
| `src/pages/auth/signin.jsx`                                                | `src/app/auth/signin/sign-in.tsx` and `page.tsx`                                                                 |
| `src/pages/robots.txt.js`, `site.webmanifest.jsx`, `browserconfig.xml.jsx` | `src/app/<name>/route.ts`                                                                                        |
| `src/middleware.js`                                                        | `src/proxy.ts`                                                                                                   |
| `src/utils/mcp/homepage-mcp.js`                                            | `src/utils/mcp/foyer-mcp.ts`                                                                                     |
| any other `src/**/*.js` or `*.jsx`                                         | the same path as `.ts` or `.tsx`                                                                                 |

A new upstream page under `src/pages/` has no mechanical target. Build it as an App Router `page.tsx` and ask the
user if the placement is unclear.

A new upstream API endpoint becomes a Foyer `route.ts` and `handler.ts` pair. Upstream handlers are a bare
`export default async function handler(req, res)` with no auth wrapper; the Foyer handler is typed and wrapped in
`withAuth`, with its `{ public }` option only where upstream's endpoint must work without a session.

## Converting JavaScript to TypeScript

Foyer is not backward compatible with Homepage. A port carries upstream's features and fixes, never a way to read
Homepage's YAML files, `HOMEPAGE_*` variables, `homepage.*` labels, `gethomepage.dev/*` annotations or
`{{HOMEPAGE_*}}` placeholders, and never a migration tool for Homepage users. When an upstream change only makes
sense for those, leave it out and list it in the report.

Read a new upstream file with `git show "$UP:<upstream path>"` and write the Foyer file at the path from
[Where upstream files go](#where-upstream-files-go); the upstream copy never enters the working tree. When the Foyer
file already exists, apply only upstream's diff (`git diff "$BASE" "$UP" -- <upstream path>`) to it; never replace a
Foyer file with a fresh conversion, since that drops Foyer's types, logging and fixes.

### Mechanical rules

| Upstream JavaScript                                                                                                                                                                                              | Foyer TypeScript                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bare imports `components/...`, `utils/...`, `widgets/...`, `test-utils/...`                                                                                                                                      | `@/components/...` and so on, in imports and in `vi.mock(...)` alike. `pnpm format` sorts them into builtin, external, `@/` and relative groups                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `import { useTranslation } from "next-i18next"`                                                                                                                                                                  | `import { useTranslation } from "next-i18next/pages"`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `process.env.HOMEPAGE_<NAME>`                                                                                                                                                                                    | `getEnv("<NAME>")` from `@/utils/env`, which reads only `FOYER_<NAME>`. Other variables use the bracket form `process.env["PORT"]`; `process.env.NEXT_PUBLIC_*` keeps the dot form and is declared in `src/types/process-env.d.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| code that reads `homepage.*` labels or `gethomepage.dev/*` annotations                                                                                                                                           | the Foyer helpers in `service-helpers.ts` and `src/utils/kubernetes/`, which read only `foyer.*` and `foyer.arpanrec.com/*`. Never add a fallback to the upstream names                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `console.log`/`warn`/`error` in server code                                                                                                                                                                      | `createLogger("<label>")` (default export of `@/utils/logger`) at the right level, naming the widget type, service, group, config member or bad value. A config warning on a per-request path uses `warnOnce` from `@/utils/warn-once`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `req.query.name`, `const { a, b } = req.query`                                                                                                                                                                   | `firstQueryValue(req.query["name"])` or `numericQueryValue(...)` from `@/app/api/query`, since a value may be a string array                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `obj.key` on a record or index signature                                                                                                                                                                         | `obj["key"]` (`noPropertyAccessFromIndexSignature`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `arr[0].x`, `map[key].x`                                                                                                                                                                                         | guard, default (`?? ""`) or use `!` only after a length check (`noUncheckedIndexedAccess`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `{ ...opts, retries: maybeUndefined }` into a typed optional member                                                                                                                                              | type the member `prop?: T \| undefined`, or add the key with a conditional spread (`...(x === undefined ? {} : { x })`) for third-party types (`exactOptionalPropertyTypes`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| untyped response bodies and `catch (e)`                                                                                                                                                                          | a type in the widget's `types.ts` (or next to the module), `unknown` narrowed with `isRecord` from `@/utils/config/types` or a type guard, and `errorMessage(e)` from `@/utils/error`. oxlint rejects `any` and `@ts-` comments                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `import cache from "memory-cache"`                                                                                                                                                                               | `import cache from "@/utils/cache"` (which re-exports one store from `src/utils/cache/`), which has no `get` or `put`: a `get` followed by a `put` becomes one `cache.getOrFetch(key, load, { type, ttlMs })`, where `load` returns the value to keep (or `undefined` to keep nothing) and `type` is the artifact type (`session` for a login, `response` for an upstream answer, `feed`, `image` or `dashboard`). A TTL that depends on the loaded value is a function (`ttlMs: (value) => ...`), and `refresh: true` replaces what is cached. A login that keeps a token goes through `cachedSession` from `@/utils/proxy/session`. `del`, `clear`, `keys` and `size` stay, with an optional type, and every call returns a promise, so await it. `ttlMs` throws for anything but a positive number. A test uses the real cache, clears it in `beforeEach`, and seeds or reads it with `seedSession`, `seed` and `peek` from `@/test-utils/cache` |
| `fetch(url, init).then((res) => res.json())` in a component or hook                                                                                                                                              | `apiFetch<T>(url, init)` from `@/utils/api-fetch`, the one function browser code uses to call `/api/*`; it resolves to the decoded JSON body                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `import { xml2js, xml2json } from "xml-js"`                                                                                                                                                                      | `xmlToCompact(xml)` from `@/utils/xml`. It returns the compact document (`_attributes`, `_text`, `_cdata`) as an object, so drop the `JSON.parse` that followed `xml2json`. It throws on malformed XML, returns `{}` for an empty string, and leaves out comments and the declaration. Code that relies on another `xml-js` option (non-compact output, `trim`, `nativeType`) is rewritten by hand against the compact document                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `mc.lookup(...)` from `minecraftstatuspinger` in `widgets/minecraft/proxy.js`                                                                                                                                    | Keep the `GameDig.query` call with type `minecraft` in `src/widgets/minecraft/proxy.ts`, and port only upstream's change to what is mapped into the response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| a deprecated API (Headless UI `Menu.Button`, `Menu.Items`, `Menu.Item`, `Disclosure.Button`, `Disclosure.Panel`, `Popover.Button`, `Popover.Panel`, the `active` render prop, `Buffer#slice`, React `FormEvent`) | The replacement the deprecation names: `MenuButton`, `MenuItems`, `MenuItem`, `DisclosureButton`, `DisclosurePanel`, `PopoverButton` and `PopoverPanel` from `@headlessui/react`, `focus`, `subarray`, `SubmitEvent`. `typescript/no-deprecated` is an error in `oxlint.config.ts`, so `pnpm lint` fails on any use. Where no replacement exists, add `// oxlint-disable-next-line typescript/no-deprecated -- <reason>`, as `src/widgets/iframe/component.tsx` does for `scrolling`                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| an unused parameter                                                                                                                                                                                              | prefix it with `_`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| a function with branches that fall off the end                                                                                                                                                                   | return on every path (`noImplicitReturns`); a `switch` case ends in `break` or `return`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| a side-effect import (`import "<module>"`)                                                                                                                                                                       | the module must resolve, since `noUncheckedSideEffectImports` fails on one TypeScript cannot find                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| a new dependency that loads native or optional modules at runtime                                                                                                                                                | add it to `dependencies` and to `serverExternalPackages` in `next.config.ts`; an untyped one gets a declaration file in `src/types/` (as `urbackup-server-api.d.ts`) or its `@types/*` package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Pages Router to App Router

| Upstream                                                         | Foyer                                                                                                                                                                                                      |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getServerSideProps` on a page                                   | an async server component `page.tsx` that calls `requirePageAuth(pathname, searchParams)` from `@/utils/app-auth` and loads the data itself; the interactive part is a `"use client"` component it renders |
| `robots.txt.js`, `site.webmanifest.jsx`, `browserconfig.xml.jsx` | the `route.ts` in that folder under `src/app/`. `site.webmanifest` and `browserconfig.xml` wrap their `GET` in `withRouteAuth` from `@/utils/app-auth`                                                     |
| `useRouter` from `next/router`                                   | `useRouter` or `useSearchParams` from `next/navigation`, in a client component, as `sign-in.tsx` does                                                                                                      |
| `req`/`res` in a page                                            | `headers()` and `cookies()` from `next/headers`, as `app-auth.ts` does                                                                                                                                     |
| `_app.jsx` providers, `_document.jsx` markup, global CSS imports | `src/app/providers.tsx`, and `src/app/layout.tsx` for markup and CSS                                                                                                                                       |
| `src/middleware.js`                                              | `src/proxy.ts`. Never add a `middleware.ts` or a `src/pages/` file                                                                                                                                         |

### Porting an API endpoint

Upstream's `src/pages/api/ping.js` reads the query untyped and exports the bare handler:

```js
import { getServiceItem } from "utils/config/service-helpers";
import createLogger from "utils/logger";

const logger = createLogger("ping");

export default async function handler(req, res) {
    const { groupName, serviceName } = req.query;
    const serviceItem = await getServiceItem(groupName, serviceName);
    // ...
}
```

Foyer's `src/app/api/ping/handler.ts` types the handler, reads the query through `firstQueryValue` and wraps it in
`withAuth`:

```ts
import { firstQueryValue } from "@/app/api/query";
import type { ApiRequest, ApiResponse } from "@/types/api";
import { withAuth } from "@/utils/auth";
import { getServiceItem } from "@/utils/config/service-helpers";
import createLogger from "@/utils/logger";

const logger = createLogger("ping");

async function handler(req: ApiRequest, res: ApiResponse) {
    const groupName = firstQueryValue(req.query["groupName"]) ?? "";
    const serviceName = firstQueryValue(req.query["serviceName"]) ?? "";
    const serviceItem = await getServiceItem(groupName, serviceName);
    // ...
}

export default withAuth(handler);
```

A new endpoint also gets `src/app/api/<path>/route.ts`, copied unchanged from any existing endpoint apart from the
handler import (`src/app/api/ping/route.ts`). Pass `withAuth(handler, { public: (req) => ... })` only where upstream's
endpoint must answer without a session, as `api/config/[path]` does for `custom.css`. The upstream test
`src/__tests__/pages/api/<p>.test.js` becomes `handler.test.ts` next to the handler and uses `createMockRes` from
`@/test-utils/create-mock-res`.

### Porting a widget file

Upstream's `widget.js` and `component.jsx` become `widget.ts` and `component.tsx` plus a `types.ts` that holds the
shape of every upstream response the component reads, as in `src/widgets/adguard/`:

- `widget.ts` keeps upstream's object as is. New widgets end it with `satisfies WidgetDefinition` (from
  `@/types/widget-definition`), as the authoring guides show.
- `component.tsx` takes `{ service }: WidgetProps` (or `WidgetProps<Options>` when it reads its own widget options)
  from `@/types/service`, and calls `useWidgetAPI<ResponseType>(widget, "<endpoint>")`.
- A custom `proxy.js` becomes a typed `proxy.ts`; the handler types and helpers are in
  `docs/src/content/docs/widgets/authoring/proxies.mdx`.
- Upstream's registry edits (`widgets.js`, `components.js`) go into `src/widgets/widgets.ts` and
  `src/widgets/components.ts` in alphabetical order.

The rest of the widget checklist is under [New service widgets](#new-service-widgets).

### Porting a test

- Paths and mocks get the `@/` prefix. Mock factories that close over spies use `vi.hoisted`, as
  `src/app/api/ping/handler.test.ts` does. A mock of `memory-cache` is dropped for the real `@/utils/cache` (see above), and a mock of
  `xml-js` becomes a mock of `@/utils/xml` whose `xmlToCompact` returns the compact object.
- Foyer's Vitest default environment is `node`, so a component or hook test starts with
  `// @vitest-environment jsdom`.
- `vitest.setup.ts` mocks `next-i18next/pages`: `t(key)` returns the key and the `common.*` formatters return the raw
  value. Port upstream assertions on formatted strings to keys and plain numbers.
- A mock of `@/utils/logger` returns a logger with `debug`, `info`, `warn` and `error`, even when upstream's mock had
  fewer. Upstream assertions on `console.*` in server code become assertions on that logger.
- Fixtures get types, often `as` the widget's `types.ts` shape. Test helpers are in `src/test-utils/`.

Run `pnpm typecheck` and `pnpm lint` after each feature rather than once at the end; the strict checks above report
most porting mistakes.

## New service widgets

Upstream adds a widget as `src/widgets/<type>/{widget.js,component.jsx,*.test.*}` and edits `widgets.js`,
`components.js`, `service-helpers.js`, `credentialed.js` and the English locale. The registry and helper edits are diffs
to files Foyer renamed (kind `renamed`). Build the Foyer widget from the checklist at the end of `docs/src/content/docs/widgets/authoring/tutorial.md`,
converting each upstream file into the matching Foyer one. Upstream's diff to `service-helpers.js` names the options
to add to the `cleanServiceGroups` whitelist. The widget's docs page (`docs/widgets/services/<type>.md` upstream) is
ported as described in [docs.md](docs.md#new-pages).

## YAML config

Homepage configures everything in YAML files; Foyer reads one Nunjucks template at `FOYER_CONFIG_FILE` (default
`./foyer.config.jsonc.njk`) that renders to a JSONC object. Its members (`settings`, `services`, `bookmarks`,
`widgets`, `docker`, `kubernetes`, `proxmox`) hold the same shapes the YAML files parsed to, plus `customCss` and
`customJs` strings for upstream's `custom.css` and `custom.js`. The loader is `src/utils/config/core/` (used
outside the folder only through its `index.ts`), and `src/utils/config/store.ts` keeps what it loaded as an entry in
Foyer's cache: the first `await getConfig(name)` or `getCustomFile(file)` loads the config, and the footer reload button (`POST /api/reload`) loads
it again. The template's only variables are the environment variables that start with `FOYER_VAR_`, under
their full name (`"{{ FOYER_VAR_X }}"`), so upstream's `{{HOMEPAGE_VAR_X}}` maps onto Nunjucks directly. Foyer
ships no default config, has no YAML parser, no placeholder substitution in Docker labels or Kubernetes annotations, and no file watching. Port every YAML-related upstream change
through this table:

| Upstream                                                                                           | Foyer                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/skeleton/*` (kind `skeleton`)                                                                 | Leave out. A new option it shows goes into the schema and types (rows below), and a new example belongs in the docs page for that member, written as [docs.md](docs.md#config-examples) describes                                                                                                                |
| `src/utils/config/yaml.js`, js-yaml schema or option changes                                       | Leave out. Note it in the report                                                                                                                                                                                                                                                                                 |
| `checkAndCopyConfig` in `config.js`                                                                | Leave out the copying. Load checks and errors live in `src/utils/config/core/` (`load.ts`, `parse.ts`, `members.ts`). Port only behavior that still makes sense for one rendered template, and keep [Config behavior to keep](#config-behavior-to-keep)                                                          |
| a loader that reads `<name>.yaml` with `readFileSync`, `substituteEnvironmentVars` and `yaml.load` | `await getConfig("<name>")`, narrowed to the type in `src/utils/config/types.ts`. Port the rest of the loader's logic unchanged                                                                                                                                                                                  |
| `substituteEnvironmentVars`                                                                        | Leave out. The template renders environment variables itself, and Docker labels and Kubernetes annotations are used as written                                                                                                                                                                                   |
| a new config file `<name>.yaml`                                                                    | A new member: add `<name>` to `CONFIG_NAMES` in `src/utils/config/core/constants.ts`, a property in `src/foyer-config/foyer.schema.json`, the internal type in `types.ts`, and the MCP descriptions. Ask the user first                                                                                          |
| a new option in a config shape                                                                     | Add it to `src/foyer-config/foyer.schema.json` and to the internal type (`src/types/service.ts` or `src/utils/config/types.ts`)                                                                                                                                                                                  |
| a new setting                                                                                      | `settings` in the schema has `additionalProperties: false`, so an editor flags a key missing from it. Add every setting upstream reads there and to `Settings` in `src/types/service.ts`, with the narrowest type the docs allow. A setting Foyer leaves out (`logpath`, `disableUpdateCheck`) stays out of both |
| `CONF_DIR`, `HOMEPAGE_CONFIG_DIR`, `path.join(CONF_DIR, ...)`                                      | Leave out. Foyer has no config folder setting. A path written in the config (Docker TLS files) is opened as written; code that needs the config file's own path uses `CONFIG_FILE` from `@/utils/config/core`. A file upstream reads from the config folder becomes a config member (ask the user)               |
| `src/components/toggles/revalidate.jsx` and its footer entry                                       | Foyer's `src/components/toggles/reload.tsx` posts to `/api/reload`, which loads the config again and keeps the old one when the new one has errors (the button then shows them in a popup). Port upstream changes to the button's look into `reload.tsx`. `/api/revalidate` stays for `dashboard.tsx`            |
| `/api/validate` YAML error details, line or column marks                                           | Leave out. Foyer returns the errors of the last load (a `file` error with the Nunjucks or JSONC position in its reason, or member errors), minus `widgets` errors, and `dashboard.tsx` renders `name`, `config` and `reason` only                                                                                |
| `/api/hash` config file list                                                                       | Leave out. The hash covers `getConfigHash()` (a hash of the loaded values, custom CSS and JS included) and `FOYER_BUILDTIME`                                                                                                                                                                                     |
| `custom.css`/`custom.js` read from the config directory                                            | Use `CUSTOM_FILES` from `@/utils/config/core` and `getCustomFile(file)` from the store, which serve the `customCss` and `customJs` members; `api/config/[path]` reads them                                                                                                                                       |
| the `settings.layout` list-to-object conversion in `getSettings`                                   | `toLoadedConfig` in `src/utils/config/core/members.ts`, applied once per load. `getSettings` in `settings.ts` only returns the stored settings                                                                                                                                                                   |
| `proxmox.yaml` shape or the Proxmox stats handler                                                  | `ProxmoxConfig` in `types.ts` and `proxmox` in the schema (per-node entries, or flat `url`/`token`/`secret`). A service's Proxmox fields are `proxmoxNode`, `proxmoxVMID`, `proxmoxType`                                                                                                                         |
| MCP YAML validation, `write_config_file`, `add_service`, `add_info_widget`, write mode             | Leave out. Foyer's MCP endpoint is read-only and returns the config template's source as text. Port new read-only tools                                                                                                                                                                                          |

### Porting a loader

Upstream loaders and the code that calls them read a YAML file on every call. A port keeps the logic after the read
and replaces the read with the store. Upstream's shape:

```js
import checkAndCopyConfig, { CONF_DIR, substituteEnvironmentVars } from "utils/config/config";

checkAndCopyConfig("docker.yaml");
const configFile = path.join(CONF_DIR, "docker.yaml");
const servers = yaml.load(substituteEnvironmentVars(readFileSync(configFile, "utf8")));
```

Foyer's, from `src/utils/config/docker.ts`:

```ts
import { getConfig } from "@/utils/config/store";
import { isRecord, type DockerServersConfig } from "@/utils/config/types";

const loaded = await getConfig("docker");
const servers = (isRecord(loaded) ? loaded : {}) as DockerServersConfig;
```

`getConfig` returns `undefined` for a member the config leaves out, so the narrowing supplies the empty default
that upstream's skeleton file gave. Every store getter is async, so a function that reads the config is async too,
and its callers await it. Read settings with `await getSettings()` from `settings.ts`, and custom CSS or JS with
`await getCustomFile(file)`.

Upstream tests feed config by mocking `fs.readFileSync` (or `existsSync`) and `js-yaml`, often with YAML strings.
Foyer tests mock the store instead and pass objects, as `src/utils/config/docker.test.ts` does:

```ts
const { store } = vi.hoisted(() => ({ store: { getConfig: vi.fn() } }));
vi.mock("@/utils/config/store", () => ({ getConfig: store.getConfig }));

store.getConfig.mockReturnValueOnce({ local: { socket: "/var/run/docker.sock" } });
```

A test that needs the real store (normalized `settings.layout`, the hash, load errors) calls `setConfigStore(values)`
and `clearConfigStore()` from `store.ts`, as `settings.test.ts` does. A test of the loader itself writes a template to
a temporary folder, as `src/utils/config/core/load.test.ts` does. Drop upstream assertions about copying skeleton
files and YAML parse errors; they have no Foyer counterpart.

### Config behavior to keep

Upstream has none of this, so an upstream change to the same code must not undo it. `load.test.ts`, `store.test.ts`,
`schema.test.ts`, `instrumentation.test.ts`, `logger.test.ts` and the `api/validate`, `api/reload` and `api/hash`
handler tests cover each point.

- There is no default config. `loadConfig()` never throws: a file that is missing, fails to render (an unset
  variable, a missing included template), is not valid JSONC, or is not an object with known members gives one
  `file` error and no values. Startup does not load the config, and the server keeps running.
- A `customCss`/`customJs` that is not a string is recorded in `getConfigErrors` and left out; the other members still
  load.
- The store keeps only a load without errors. A failed load is handed to its readers and not stored, so the next
  read loads the file again, and neither is the dashboard payload built from it. A reload replaces the stored config
  only when the new load has no errors.
- A template name that is not absolute is relative to the template that includes it, and an absolute path may point
  anywhere on the filesystem. Template output is not HTML-escaped.
- Foyer writes nothing into the config folder. The user-facing schema is `src/foyer-config/foyer.schema.json`,
  exported by the `@arpanrec/foyer` package as `./schema.json`; a top-level `$schema` key in the config is skipped.
- Paths in the config (Docker TLS files) are opened as written, never joined to the config file's folder.
- Every server message goes through `createLogger`, config loading and startup included. Upstream's `logpath` setting
  stays out: the log folder is `logs` under `dataDir()` (`FOYER_DATA_DIR`, default `/tmp/foyer`), so the logger never
  waits for the config. Port upstream's `logger.*` calls as they are, and turn any server-side `console.*` call in a
  port into a `createLogger` call. Upstream changes to the Docker entrypoint's `logs` folder handling stay out.
- Node.js 22.18+ (or 23.6+) is required, for the repository's own `.ts` scripts: `package.json` `engines` says so,
  `docs/src/content/docs/installation/source.md` says so, and the Docker image runs Node.js 26. Never lower these to match an upstream
  Node.js version.
- `getConfig` returns a `structuredClone`, because callers (`api-response.ts`, `widget-helpers.ts`) change what they
  get. Do not freeze the stored values.
- `getConfigHash()` must give the same hash on every server that loaded the same config, so it never hashes a time.
  `/api/hash` adds `FOYER_BUILDTIME`, which the Docker entrypoint sets to the container start time, so open dashboards
  reload after a restart.

## Files Foyer owns

Foyer's version wins for `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `Dockerfile`, `docker-entrypoint.sh`,
`.dockerignore`, `.devcontainer/`, `next.config.ts`, `tsconfig.json`, the Vitest config,
`tsconfig.cli.json`, `src/cli/`, `src/build/`, and the `package.json` fields `name` (`@arpanrec/foyer`), `version`,
`type`, `exports`, `bin`, `files`, `scripts`, `engines` and `devEngines`. Foyer publishes that npm package (the
config JSON Schema, the production build and the `foyer` command), so its `package.json` has no `"private": true` and no
`preinstall` script (`devEngines.packageManager` enforces pnpm); never take either back from upstream. For an
upstream change to one of these, keep Foyer's copy and port only the part that also matters to Foyer, such as a
dependency bump. The docs site's files (`docs/package.json`,
`docs/astro.config.mjs`, `mkdocs.yml` and the Python files) are covered in [docs.md](docs.md#where-upstream-docs-files-go). Upstream's dev
container copies `src/skeleton` into `config/`; Foyer's creates no config file and runs Node.js 22, so keep that.

Foyer's CI is the Gitea Actions workflows in `.gitea/workflows/`. Its own GitHub Actions workflows and
`dependabot.yml` are in `.github/`, for the GitHub copy of the repository; every job there has an `if:` that starts
with `github.server_url == 'https://github.com' && github.repository == 'arpanrec/foyer'`, so it runs only on
github.com. Foyer's version wins for both folders: a port never deletes, replaces or edits a file in `.gitea/` or
`.github/`, and when a port renames a `package.json` script or changes a check command, update every workflow that
runs it. Upstream changes under `.github/` are handled by status:

| Upstream change under `.github/`                                                           | Do                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An edit (`M`) to a file Foyer also has, such as `workflows/lint.yml`                       | Keep Foyer's copy. List the upstream change in the report when it bumps an action, a Node.js or pnpm version or a check Foyer's workflow also runs                                                                                                         |
| A change to a file Foyer does not have, such as an issue template or `release-drafter.yml` | Leave it out                                                                                                                                                                                                                                               |
| A new workflow (`A` under `workflows/`)                                                    | Stop and ask the user (`AskUserQuestion`), naming the file and what it does: leave it out, or port it. A ported workflow follows Foyer's existing ones (`runs-on`, pinned action SHAs, `arpanrec/foyer` names) and gets the `if:` guard above on every job |

Foyer's only git hook is `.git-hooks/pre-commit`, a Betterleaks scan of the staged changes and then of the whole
git history (CI runs `betterleaks` itself and never the hook); keep it
and `.betterleaks.toml` as dev has them. Foyer uses no pre-commit framework: leave upstream's `.pre-commit-config.yaml`
out, and port any formatting or lint rule it adds to `pnpm format` or `pnpm lint` instead.

- `package.json`: take upstream's new dependencies and version bumps (keep the higher version), and add `@types/*`
  packages where a new dependency needs them. `js-yaml`, `memory-cache`, `@types/memory-cache`, `xml-js`, `minecraftstatuspinger`,
  `compare-versions` and `tailwind-scrollbar` stay out of `package.json` and `next.config.ts`, whatever version upstream
  bumps them to; their replacements are `@/utils/cache`, `@/utils/xml` (built on `fast-xml-parser`), `gamedig` and, for
  the scrollbar plugin, the base rule in `src/styles/globals.css`. Leave the plugin out of a port of upstream's
  `tailwind.config.js` too.
- `pnpm-lock.yaml`: never edit it by hand or copy upstream's. Run `pnpm install` once `package.json` is final. If pnpm refuses a version as too recent, add it to `minimumReleaseAgeExclude` in
  `pnpm-workspace.yaml` and list it in the report.
- Locales: Crowdin updates every `public/locales/*/common.json` upstream, and Foyer adds its own keys to all of them.
  Port the non-English files with `scripts/port-locales.py`, which applies only the keys upstream changed between the
  two tags (added, edited or removed), in upstream's key order, and leaves every other key as Foyer has it. Dry-run
  it first; it reports a conflict where Foyer changed a key upstream also changed:

    ```bash
    python3 -I .agents/skills/upstream-pull-tag/scripts/port-locales.py "$BASE" "$UP"           # dry run
    python3 -I .agents/skills/upstream-pull-tag/scripts/port-locales.py "$BASE" "$UP" --apply
    pnpm exec oxfmt public/locales
    ```

    Port `public/locales/en/common.json` by hand with the feature that adds each key, since Foyer edits English
    directly. Afterwards this prints nothing when every upstream key matches upstream's value:

    ```bash
    for f in public/locales/*/common.json; do
        n=$(jq -n --slurpfile a "$f" --slurpfile b <(git show "$UP:$f") \
            '[$b[0] | paths(scalars)] | map(. as $p | select(($a[0] | getpath($p)) != ($b[0] | getpath($p)))) | length')
        [ "$n" != 0 ] && echo "$f $n"
    done
    ```
