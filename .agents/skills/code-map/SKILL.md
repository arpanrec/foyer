---
name: code-map
description: "Architecture and code map of Foyer (Next.js 16 App Router, TypeScript). Explains how config becomes a rendered dashboard and how a widget request reaches an upstream service, and lists where each concern lives: src/app pages, layout and providers, every /api endpoint and the route adapter, the src/proxy.ts host and auth gate, config loading with Docker, Kubernetes and Proxmox discovery, the service widget proxy pipeline, information widgets, client components and contexts, shared types, build files, and the Astro Starlight docs site (the @foyer/docs pnpm workspace package in docs/: pages, sidebar, assets, theme, link check, build and CI). Load when locating code, tracing data from config to the browser, or planning a change that touches several of these areas."
metadata:
    version: "0.1.7"
---

# code-map

## Architecture

Foyer reads its configuration on the server: one Nunjucks template that renders to JSONC (`FOYER_CONFIG_FILE`, loaded on
the first read and again by the footer reload button; without it the dashboard shows the error), Docker labels and Kubernetes annotations. The server renders the
dashboard with that data already loaded, and the browser then keeps it fresh through SWR requests to `/api/*`.
Credentials never leave the server: the service list the browser receives keeps only whitelisted widget options, and
every widget call goes through `/api/services/proxy`, which reloads the full widget configuration and calls the
upstream API itself.

Service widgets and information widgets are separate systems. Service widgets (`widget:` under a service in the `services` member) live in
`src/widgets/<type>/` and go through the services proxy. Information widgets (the `widgets` member, shown in the
header) live in `src/components/widgets/<type>/` and use their own endpoints under `/api/widgets/`.

## Top level

| Path                                         | What it is                                                                                                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`                                   | App Router: the dashboard page, sign-in page, metadata routes and all API routes                                                                                                                                         |
| `src/proxy.ts`                               | Next.js request proxy (middleware): host validation and sign-in redirect                                                                                                                                                 |
| `src/instrumentation.ts`                     | `register()` runs `src/instrumentation-node.ts` on the Node.js runtime, which maps Foyer's auth env vars to the `NEXTAUTH_*` ones next-auth reads, checks the auth env and exits on failure; it does not load the config |
| `src/components/`                            | React components for the dashboard, service cards, bookmarks, information widgets                                                                                                                                        |
| `src/widgets/`                               | Service widgets, one folder per type, plus the `widgets.ts` and `components.ts` registries                                                                                                                               |
| `src/utils/`                                 | Server and shared logic: config, proxy, auth, Docker, Kubernetes, logging                                                                                                                                                |
| `src/types/`                                 | Shared types, such as `service.ts`, `widget-definition.ts`, `api.ts` and `process-env.d.ts`                                                                                                                              |
| `src/test-utils/`                            | Vitest helpers                                                                                                                                                                                                           |
| `src/foyer-config/foyer.schema.json`         | JSON Schema of the rendered config, exported by the `@arpanrec/foyer` package as `./schema.json`                                                                                                                         |
| `src/cli/`, `tsconfig.cli.json`              | The package's `foyer` command (`foyer.ts`, `args.ts`, `init.ts`, `close-logger.ts`), built to `dist/cli/`                                                                                                                |
| `src/build/package-externals.ts`             | Run by `prepack`: swaps `.next/node_modules` links into pnpm's store for shim packages                                                                                                                                   |
| `src/styles/`                                | Global CSS, theme CSS and fonts                                                                                                                                                                                          |
| `public/`                                    | Static assets and `locales/<lang>/common.json`                                                                                                                                                                           |
| `docs/`                                      | User docs site: the private `@foyer/docs` pnpm workspace package, built with Astro Starlight (see [Docs site](#docs-site))                                                                                               |
| `pnpm-workspace.yaml`                        | The workspace: the app is the root package (`@arpanrec/foyer`) and `docs` its member; one `pnpm-lock.yaml` covers every package                                                                                          |
| `next.config.ts`                             | `output: "standalone"` unless `FOYER_NPM_PACKAGE=true`, `serverExternalPackages`                                                                                                                                         |
| `Dockerfile`, `docker-entrypoint.sh`         | Container image; the entrypoint sets up PUID/PGID and runs `node server.js`                                                                                                                                              |
| `.git-hooks/pre-commit`, `.betterleaks.toml` | The only git hook: Betterleaks on staged changes and the whole history; CI runs `betterleaks git` itself on the whole history                                                                                            |
| `.gitea/workflows/`                          | Gitea Actions CI: oxlint, tsc, format, Vitest, docs build, Betterleaks; uploads reports as artifacts                                                                                                                     |
| `.github/`                                   | GitHub Actions workflows (lint, tests, Betterleaks, CodeQL, Docker, npm, docs, release) and Dependabot; every job runs only on github.com                                                                                |
| `.devcontainer/`                             | VS Code dev container: Node.js 22 and pnpm; it creates no config file                                                                                                                                                    |

## Page rendering

1. `src/app/layout.tsx` is a server component with `dynamic = "force-dynamic"`. It reads the settings and the
   translations at request time, links `/api/config/custom.css`, and wraps everything in `Providers`.
2. `src/app/providers.tsx` (client) stacks `SessionProvider` (next-auth), `I18nProvider`, `SWRConfig` (whose fetcher is `apiFetch` from `src/utils/api-fetch.ts`) and the
   contexts from `src/utils/contexts/` (`settings`, `theme`, `color`, `tab`). It also holds a Tailwind safelist for
   class names built at runtime.
3. `src/app/page.tsx` calls `requirePageAuth` (`src/utils/app-auth.ts`), then `getDashboardData()` from
   `src/utils/config/dashboard.ts`. That function keeps one entry in the cache (`src/utils/cache/`), loaded once for
   concurrent requests, holding the settings and the `/api/services`, `/api/bookmarks` and `/api/widgets` payloads.
4. `src/app/dashboard.tsx` (client) receives that payload as the SWR `fallback`, renders tabs, service groups,
   bookmark groups, information widgets and quick launch, loads `custom.js`, and checks `/api/hash` on tab focus to
   reload when the loaded config (custom CSS and JS included) changed.

`src/app/auth/signin/` is the sign-in page. `robots.txt`, `site.webmanifest` and `browserconfig.xml` are folders
under `src/app/` with a `route.ts`, generated from settings.

`src/app/error.tsx` and `src/app/global-error.tsx` are the App Router error boundaries. `error.tsx` catches render
errors under the root layout and still sits inside `Providers` (so `useTranslation` and the contexts work);
`global-error.tsx` catches errors thrown by the root layout itself, so it defines its own `html`/`body` and cannot
use `Providers`, i18n or the theme classes. Most config-loading errors never reach either one today: `layout.tsx`,
`dashboard.ts` and `api-response.ts` each catch their own errors and fall back to empty data so the dashboard still
renders. A config file that does not load, and single members that fail, come back from
`/api/validate`, and `dashboard.tsx` shows them in place of the dashboard (`widgets` errors are left out, so a broken
`widgets` member hides only the information widgets).

## API routes

`toRouteHandlers` in `src/utils/api-route.ts` turns a `handler.ts` into the `route.ts` exports. It builds `req.query`
(dynamic segments override query params), parses JSON and form bodies up to 1 MB, and gives `res` the `status`,
`json`, `send` and `redirect` methods with ETag handling. `src/app/api/query.ts` has `firstQueryValue` and
`numericQueryValue` for query values that may be arrays.

| Endpoint                                                          | Purpose                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `services`, `bookmarks`, `widgets`                                | Cleaned config payloads from `src/utils/config/api-response.ts`                                                                                                                                                                                                                            |
| `services/proxy`                                                  | The service widget proxy (see below)                                                                                                                                                                                                                                                       |
| `widgets/<type>`                                                  | Server data for information widgets: glances, resources, weather, stocks, kubernetes, longhorn, openmeteo, openweathermap, customapi                                                                                                                                                       |
| `docker/stats`, `docker/statuses`                                 | Container stats and status for a service's `container` and `server`                                                                                                                                                                                                                        |
| `kubernetes/stats/[...service]`, `kubernetes/status/[...service]` | Pod stats and status                                                                                                                                                                                                                                                                       |
| `proxmox/stats/[...service]`                                      | Proxmox VM or container stats                                                                                                                                                                                                                                                              |
| `icons/[...path]`                                                 | Icons from the `mdi`, `si`, `sh` and `di` sets, downloaded from a CDN on first use and kept in the cache (`src/utils/icons.ts`); this route, `icon-proxy` and `background` download again for a request with `Cache-Control: no-cache` (`requestsNoCache` in `src/utils/cache-control.ts`) |
| `icon-proxy`                                                      | Remote images the config or a widget pointed at with a full URL; refuses any other address (`src/utils/image-allowlist.ts`, one cache entry per address)                                                                                                                                   |
| `background`                                                      | The image behind the `background` setting when it is a full URL; public, takes no URL from the request                                                                                                                                                                                     |
| `mjpeg`                                                           | Streams the camera of a service's `mjpeg` widget; the address comes from the config, never from the request                                                                                                                                                                                |
| `ping`, `siteMonitor`                                             | Service status checks                                                                                                                                                                                                                                                                      |
| `search/searchSuggestion`                                         | Search provider suggestions                                                                                                                                                                                                                                                                |
| `config/[path]`                                                   | Serves `custom.css` (public) and `custom.js` from the `customCss` and `customJs` members                                                                                                                                                                                                   |
| `hash`                                                            | Hash of the loaded config values and `FOYER_BUILDTIME`, used by the dashboard to detect changes                                                                                                                                                                                            |
| `reload`                                                          | POST: loads the config again; replaces the stored config and clears the dashboard, `response` and `session` cache entries only if it loads cleanly, else answers 422 with the reason                                                                                                       |
| `revalidate`                                                      | Clears the cached dashboard payload                                                                                                                                                                                                                                                        |
| `validate`                                                        | Errors from the last config load, except `widgets`, shown in place of the dashboard                                                                                                                                                                                                        |
| `theme`, `healthcheck`                                            | Theme settings; health probe used by the Docker `HEALTHCHECK`                                                                                                                                                                                                                              |
| `auth/[...nextauth]`                                              | next-auth (OIDC or password login, opt-in)                                                                                                                                                                                                                                                 |
| `mcp`                                                             | Opt-in, read-only Model Context Protocol endpoint for the config template source and load errors (`src/utils/mcp/foyer-mcp.ts`)                                                                                                                                                            |

## Security gates

- `src/proxy.ts` is the Next.js `proxy` file convention, unrelated to the widget proxy layer. It runs before every
  page and API route except static assets; `/api/auth` and `/auth/*` only get the Content-Security-Policy header. It
  rejects hosts not in `FOYER_ALLOWED_HOSTS`
  (`localhost`, `127.0.0.1` and `[::1]` on `PORT` are always allowed, `*` allows any). When `FOYER_AUTH_ENABLED=true`
  it redirects to `/auth/signin` without a session token, except for `/api/healthcheck`, `/api/config/custom.css`,
  `/api/background` and `/api/mcp` (which checks its own bearer token). With auth on it marks
  responses `Cache-Control: private, no-store`, and it adds the Content-Security-Policy header from `src/utils/csp.ts`, except on the
  image routes (`icon-proxy`, `background`, `icons`), whose `sendIcon` sets their own policy and cache headers.
- `withAuth` in `src/utils/auth.ts` repeats the host and session check inside each API handler.
- `validateAuthEnv` in `src/utils/auth-config.ts` checks the auth env (external URL, password or OIDC settings, secret
  length). `src/instrumentation-node.ts`, run by `register()`, runs it and exits on failure; the next-auth handler
  calls it on import too.
  `src/utils/app-auth.ts` has `requirePageAuth` for pages and `withRouteAuth` for route handlers.

## Config loading

All in `src/utils/config/`:

- `core/`: the loader, used outside the folder only through `core/index.ts`. `constants.ts` has `CONFIG_FILE`
  (`FOYER_CONFIG_FILE` resolved from the working directory, default `foyer.config.jsonc.njk`), `CONFIG_NAMES`,
  `CONFIG_MEMBERS` (the names plus `customCss` and `customJs`), `CUSTOM_FILES` (`custom.css`, `custom.js`) and the
  `ConfigLoadError` and `LoadedConfig` types. `render.ts` renders the template with Nunjucks: the environment variables
  whose names start with `FOYER_VAR_` are its only variables (under their full name), output is not escaped, `throwOnUndefined` fails on an unset variable, and a loader rooted at
  `/` resolves every name that is not absolute against the including template. `parse.ts` parses the result with
  `jsonc-parser` (comments and trailing commas allowed, the first error reported with its line and column) and checks
  that it is an object with no unknown keys (`$schema` is skipped). `members.ts` checks that `customCss` and
  `customJs` are strings, turns a `settings.layout` list into an object, and hashes the values. `load.ts` has
  `loadConfig()`, which never throws: a file that does not load gives one `file` error and no values, and a bad member
  is left out with an error of its own. Foyer writes nothing into the config folder.
- `store.ts`: the loaded config, kept as one regular entry (`foyerConfig`, no artifact type) in the cache from
  `src/utils/cache/`, and the async getters. The first
  `getConfig(name)`, `getCustomFile(file)`, `getConfigErrors()` or `getConfigHash()` reads the entry and, without
  one, calls `loadConfig()`; concurrent reads share one load. Only a load without errors is stored. A failed one is
  handed to the readers that shared it, and the next read loads the file again, so a fixed file shows up without a
  reload. Clearing the cache makes the next read load the file again. `reloadConfigs()` loads again and replaces the state only when there are no errors,
  else throws with every reason. `getConfig(name)` returns a `structuredClone` (callers mutate what they get). While
  `next build` prerenders, the getters return an empty config without loading. `setConfigStore` and
  `clearConfigStore` are for tests.
- `settings.ts`: `getSettings`, which returns the stored settings. Docker labels and Kubernetes annotations are used as
  written, with no placeholder substitution.
- `types.ts`: raw config shapes, including `ProxmoxConfig` (per-node entries or flat top-level credentials).
  `src/foyer-config/foyer.schema.json` describes the matching user-facing shapes, and `schema.test.ts` checks that it
  has one property per `ConfigMember` and that the package exports it.
- `service-helpers.ts`: services from the services config (`servicesFromConfig`), Docker labels (`servicesFromDocker`,
  reading `foyer.*` labels), and Kubernetes (`servicesFromKubernetes`). `cleanServiceGroups` turns
  raw services into the browser payload and copies only whitelisted widget options. For the proxy,
  `getServiceWidget(group, service, index)` reloads the full widget config, credentials included.
- `widget-helpers.ts`: the widgets config for information widgets. `cleanWidgetGroups` strips `username`, `password`,
  `key`, `apiKey`, `headers`, `requestBody` and `method` (and `url`, except for `search` and `glances`) before
  options reach the browser, and
  `getPrivateWidgetOptions(type, index)` returns them on the server.
- `api-response.ts`: `servicesResponse`, `bookmarksResponse` and `widgetsResponse` merge every source, apply
  `settings.layout` ordering and weights, and nest groups.
- `docker.ts`, `kubernetes.ts`, `proxmox.ts`: read the docker, kubernetes and proxmox configs into client
  configs. `src/utils/docker/` and `src/utils/kubernetes/` hold the stats, status, ingress, HTTPRoute and Traefik
  discovery helpers. Kubernetes annotations use `foyer.arpanrec.com/*`, read directly off `resource.metadata`.
- `dashboard.ts`: the cached SSR payload and `invalidateDashboardData`. While the config has load errors the payload
  is built on every request and not cached. `translations.ts`: server-side i18n resources.
  `shvl.ts`: `get` and `set` by dotted path, used for Kubernetes annotations, Docker labels and `customapi` mappings.

## Service widget pipeline

```
services config / Docker labels / K8s annotations
  -> service-helpers.ts (read the store, labels and annotations as written)
  -> cleanServiceGroups (whitelist) -> /api/services -> dashboard -> components/services/group, list, item
  -> components/services/widget.tsx looks up widgets/components.ts[type] -> widgets/<type>/component.tsx
  -> useWidgetAPI (utils/proxy/use-widget-api.ts, SWR)
  -> GET /api/services/proxy?group&service&index&endpoint&query
  -> app/api/services/proxy/handler.ts: getServiceWidget, widgets/widgets.ts[type],
     mappings or allowedEndpoints check, segments and params, then the proxy handler
  -> utils/proxy/handlers/{generic,credentialed,jsonrpc,synology,unifi}.ts or widgets/<type>/proxy.ts
  -> utils/proxy/http.ts httpProxy (redirects, gzip, cookie jar, optional IPv4 only)
  -> validate-widget-data.ts, sanitizeErrorURL -> JSON back to the component
```

`docs/src/content/docs/widgets/authoring/proxies.mdx` has the same flow as a request lifecycle diagram, and `metadata.mdx` describes the
endpoint rules each step applies.

The proxy handler has special cases: a `calendar` widget is looked up under its `ical` registry key and its
proxy runs without endpoint checks, and the `unifi_console` information widget calls this proxy as the
`unifi_console` registry entry (an alias of `unifi`). `docker`, `kubernetes` and `proxmoxvm` widgets have no
`widget.ts`; their components call the dedicated API routes.

Service widget UI pieces are in `src/components/services/widget/` (`container.tsx`, `block.tsx`, `error.tsx`,
`highlight-context.tsx`), with `src/utils/widget-fields.ts` and `src/utils/highlights.ts` next to them.

## Information widgets

```
widgets config -> widget-helpers.ts (cleanWidgetGroups) -> /api/widgets -> dashboard
  -> components/widgets/widget.tsx looks up widgetMappings[type] -> components/widgets/<type>/
  -> optional server data from /api/widgets/<type>/handler.ts (getPrivateWidgetOptions)
```

## Other client code

- `src/components/`: `quicklaunch.tsx` (search and launcher), `tab.tsx`, `bookmarks/`, `toggles/` (theme, color,
  sign out, the footer config reload), `resolvedicon.tsx` (icon resolution), `favicon.tsx`, `version.tsx`, `errorboundry.tsx`,
  `swr-cache-persistence.tsx`, and `services/` for cards, status, ping, site monitor, Kubernetes and Proxmox status.
- `src/utils/contexts/`, `src/utils/hooks/`, `src/utils/styles/themes.ts`, `src/utils/layout/columns.ts`,
  `src/utils/weather/` (condition maps), `src/utils/swr-cache.ts`. `src/utils/api-fetch.ts` is the one function browser code uses to call `/api/*`: the SWR
  fetcher and every direct call go through it.

## Other server utilities

- `src/utils/cache/`: `store.ts` implements the `CacheStore` interface in `types.ts` with `MemoryCacheStore`, built on
  `CacheableMemory` from `@cacheable/memory`. Each entry
  has its own TTL (`ttlMs`, a function of the value, or the type's policy); `LRU_SIZE` is 0, so LRU eviction is off and
  there is no limit on the number or size of entries. Values are stored by reference (`useClone: false`), an entry
  counts as expired from its exact expiry millisecond, and an unref'd timer removes expired entries every
  `EXPIRY_CHECK_INTERVAL_MS` (60 s). Entries are listed in no set order, so the debug page sorts them. `store.ts`
  default-exports one shared instance on `globalThis`, and `index.ts` re-exports it, so callers import
  `@/utils/cache`.
- `src/utils/error.ts`: `errorMessage(e)`, `errorDigest(e)` (the digest Next.js attaches to errors from Server
  Components), `errorDetails(e)` (the full text for an expandable details view).
- `src/utils/env.ts`: `getEnv(name)` for `FOYER_<name>`, and `dataDir()` (`FOYER_DATA_DIR`, default `/tmp/foyer`), the
  folder under which the logger keeps its files.
- `src/utils/logger.ts`: `createLogger(label)` for every server message, config loading and startup included. It
  writes to the console and to `foyer.log` in `logDir()` (`logs` under `dataDir()`), as `LOG_TARGETS` picks, and falls
  back to console-only with a warning when it cannot create or write the folder, or when the file transport emits an
  error. It reads no config, so it works before the config loads. The winston instance lives on `globalThis`, so
  instrumentation and every route bundle share one set of transports. Once created, it also routes server `console.*`
  calls through winston.
  `closeLogger()` ends it and waits for the transports, for a process about to exit. Browser code cannot use it and
  keeps `console`.

## Docs site

The user docs at `https://foyer.arpanrec.com` are the `docs/` workspace package. `pnpm docs:dev` and `pnpm docs:build`
at the root run its `dev` and `build` scripts through `pnpm --filter @foyer/docs`; Astro needs Node.js 22.23.4 or
later (`engines` in `docs/package.json`).

| Path                                       | What it is                                                                                                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/src/content/docs/`                   | Every page, Markdown (`.md`) or MDX (`.mdx`, for pages that import Starlight components such as `Tabs` or `LinkCard`). A page's path is its URL                               |
| `docs/src/content/docs/widgets/authoring/` | The contributor guides for service widgets: `useWidgetAPI`, `Container` and `Block`, `WidgetDefinition`, the proxy handlers, translations and the tutorial                    |
| `docs/astro.config.mjs`                    | Site URL, redirects, the Starlight settings (logo, favicon, social link, edit link, custom CSS), the sidebar, and the `astro-mermaid` and `starlight-links-validator` plugins |
| `docs/src/pages/foyer.schema.json.ts`      | Serves `src/foyer-config/foyer.schema.json` minified at `/foyer.schema.json`, the URL in the schema's `$id`                                                                   |
| `docs/src/content.config.ts`               | The `docs` collection and Starlight's `i18n` collection; `docs/src/content/i18n/en.json` holds English label overrides                                                        |
| `docs/src/styles/custom.css`               | The theme: a blurred background image with translucent, blurred panels and white text in light and dark mode                                                                  |
| `docs/src/assets/`                         | The header logo files, imported by the config                                                                                                                                 |
| `docs/public/`                             | Files served as they are: `assets/` (images pages link as `/assets/<file>`), `favicon.ico`, `CNAME`                                                                           |
| `docs/dist/`, `docs/.astro/`               | Build output and Astro's generated types, ignored by git and by the root lint and format checks                                                                               |

The sidebar lists the service and information widget folders with `autogenerate`, so a new widget page needs no
sidebar entry; each folder's `index.md` comes first through `sidebar.order: 0`. Pages use Starlight asides (`:::note`,
`:::tip`, `:::caution`, `:::danger`), absolute links with a trailing slash, and `title` and `description` front
matter. The build fails on a broken internal link or anchor (`starlight-links-validator`), so it doubles as the docs
check. CI runs it in `.gitea/workflows/docs.yml`, and `.github/workflows/docs-publish.yml` builds it on pull requests
and publishes `docs/dist` to GitHub Pages on a tag. The root `tsc` and Vitest do not cover `docs/`, so the docs package
is checked by its own build.

## Test setup

`vitest.setup.ts` also installs jest-dom, a memory `localStorage` for jsdom tests, `FOYER_ALLOWED_HOSTS=*`,
`LOG_TARGETS=stdout` (no log file), and a
`next-auth/react` mock. Coverage excludes the widget registries (`widgets.ts`, `components.ts`) and the root config files.
