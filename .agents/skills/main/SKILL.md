---
name: main
description: "Project guide for the Foyer repository, a self-hosted dashboard that is a strict TypeScript fork of Homepage on the Next.js 16 App Router with an Astro Starlight docs site. Covers what the project is and how it differs from upstream, the pnpm commands, when to run the checks and the 100% coverage rule for changed code, docs page conventions, the Gitea and GitHub Actions workflows, the Betterleaks pre-commit hook, and the coding conventions: strict compiler options, API endpoint layout, the Nunjucks JSONC config template and its loader and store, environment variables, server dependencies, translations, tests, apiFetch and httpProxy, logging and log levels, and the widget authoring guides. Load at the start of every task in a Foyer checkout, before reading or changing any code or docs."
metadata:
    version: "0.1.7"
---

# main

## What this project is

Foyer is a self-hosted application dashboard and a TypeScript fork of [Homepage](https://gethomepage.dev). It is a
Next.js 16 App Router app (React 19, strict TypeScript, Tailwind 4) that renders services, bookmarks and widgets from
one Nunjucks config template that renders to JSONC, Docker labels, and Kubernetes annotations. Every call to a backend service goes
through the Foyer server, so API keys never reach the browser. The user docs at <https://foyer.arpanrec.com> are an
Astro Starlight site in `docs/`, the private `@foyer/docs` package of the pnpm workspace that
`pnpm-workspace.yaml` declares; the app stays at the repository root as the workspace root package.

Upstream Homepage is written in JavaScript on the Next.js Pages Router, with routes under `src/pages/` and request
gating in the deprecated `src/middleware.js`. Foyer runs the same dashboard on the App Router (`src/app/`) with strict
TypeScript and the Next.js 16 `src/proxy.ts`, and it tracks the latest Next.js and React releases. Features and fixes
still come from upstream releases and get ported into this layout, so a change never adds a `src/pages/` route, a
middleware file, or a `.js` or `.jsx` source file.

### Features Foyer added ahead of upstream

Foyer has its own implementation of each feature below, written before upstream had one. When an upstream release
adds the same feature, stop before porting it and ask the user which implementation to keep: Foyer's, upstream's, or
a merge of the two. Never replace Foyer's code with upstream's, or drop upstream's change, without that answer. Remove
a feature from this list once the user has decided.

- Glances 5 API support (`"version": 5` on the Glances service and info widgets). `src/widgets/glances/proxy.ts`
  and `src/widgets/glances/normalize.ts` reshape a Glances 5 response into the Glances 4 shape the widgets read, and
  `src/app/api/widgets/glances/handler.ts` does the same for the info widget's uptime, sensors and fs calls.

Add a feature to this list in the same change that implements it.

## Commands

pnpm is the only supported package manager: `devEngines.packageManager` in `package.json` makes any other one fail.
The repository is also the `@arpanrec/foyer` npm package, so `package.json` has no `private` flag and no `preinstall`
script. It exports the config JSON Schema `src/foyer-config/foyer.schema.json` as `./schema.json`, and its `foyer` command
(`src/cli/`, compiled to `dist/cli/` by `pnpm build:cli` with `tsconfig.cli.json`) runs the production build it ships
with Next.js's server, in the user's current folder. `pnpm pack` and `pnpm publish` run `prepack`, which builds with
`FOYER_NPM_PACKAGE=true` (no standalone output) and replaces Turbopack's `.next/node_modules` links into pnpm's store
with shim packages (`src/build/package-externals.ts`). Runtime dependencies of the server belong in `dependencies`.

```bash
pnpm install                 # Node.js 22.18+ (or 23.6+), which runs the repository's own .ts scripts natively
pnpm dev                     # http://localhost:3000, reads ./foyer.config.jsonc.njk (or FOYER_CONFIG_FILE)
pnpm build                   # production build; also type checks, so a type error fails the build
FOYER_ALLOWED_HOSTS=host:port pnpm start

pnpm lint                    # oxlint --type-aware .
pnpm typecheck               # tsc --noEmit
pnpm format                  # oxfmt, writes changes
pnpm format:check            # oxfmt --check and prettier --check .

pnpm test                    # vitest run
pnpm test:coverage
pnpm test:watch
pnpm exec vitest run src/widgets/adguard                          # one directory
pnpm exec vitest run src/widgets/adguard/component.test.tsx -t "placeholders"   # one test by name

pnpm docs:dev                # docs site at http://localhost:4321 (Astro needs Node.js 22.23.4+)
pnpm docs:build              # static docs site in docs/dist/; fails on a broken internal link or anchor
```

Docs pages are Markdown under `docs/src/content/docs/`, and a page's path there is its URL. A page that needs
Starlight components (`Tabs`, `CardGrid`, `LinkCard`) is `.mdx` and imports them from
`@astrojs/starlight/components`. Notes use `:::note`, `:::tip`, `:::caution` and `:::danger` asides, internal links are
absolute routes with a trailing slash (`/configs/settings/`), and images live in `docs/public/assets/` and are linked
as `/assets/<file>`. The sidebar is in `docs/astro.config.mjs`; it lists the service and information widget folders
on its own, so a new widget page needs no sidebar entry.

Do not run the checks below while a feature is still being built. When a change is done, ask the user whether the
feature implementation is complete, and run them only after the user says it is. Then run `pnpm typecheck`,
`pnpm lint`, `pnpm test` and `pnpm format`, plus `pnpm docs:build` when anything under `docs/` changed, and `pnpm test:coverage` for any code change. Code coverage of the changed code must be 100%: read the report
for every line and branch the change touches, and add tests until none is uncovered. If a line cannot be reached,
say which one and why instead of leaving it silently uncovered.

The Gitea Actions workflows in `.gitea/workflows/` run the same checks on every push and pull
request to the Gitea repository, on any branch, on a runner (`runs-on: any`) that has Node.js (22.23.4 or later, for Astro) and `betterleaks` installed.
Each job that runs pnpm first installs Corepack 0.36.0 into the job's temp folder and puts it first on the `PATH`,
because the Corepack bundled with Node.js 22 and 24 cannot run pnpm 12 or read `devEngines` without a version:
`lint.yml` (oxlint, `tsc`, `format:check`), `test.yml` (Vitest with coverage), `docs.yml` (`pnpm docs:build`) and
`betterleaks.yml` (`betterleaks git` with `.betterleaks.toml`, a scan of the whole git history). The oxlint and Vitest JUnit reports, the coverage report and the Betterleaks report are uploaded
as artifacts even when the job fails. `.github/` holds the GitHub Actions workflows and `dependabot.yml` for
the GitHub copy of the repository; its `lint.yml` runs oxlint and `format:check`, and its `betterleaks.yml` runs the
same Betterleaks scan. Every job in them has an `if:` that starts with
`github.server_url == 'https://github.com' && github.repository == 'arpanrec/foyer'`, so they never run on Gitea; a
new job gets the same guard. A change to a `package.json` script or a check command updates every workflow that runs
it, in `.gitea/workflows/` and `.github/workflows/`.

The only git hook is `.git-hooks/pre-commit`, a Betterleaks scan of the staged changes and then of the whole git history with
`.betterleaks.toml`, turned on once per clone with `git config --local core.hooksPath .git-hooks`. CI never runs the
hook; its workflows call `betterleaks` directly. The repository has no pre-commit
framework config, so `pnpm format` before a commit is what keeps files formatted.

## Conventions

- Import from `src` through the `@/` alias. `oxfmt` sorts imports into builtin, external, `@/` internal and relative
  groups separated by blank lines.
- TypeScript is strict, and oxlint rejects `any` and `@ts-` comments. Use `unknown` and narrow it. `tsconfig.json`
  and `tsconfig.cli.json` also turn on `noUncheckedIndexedAccess` (an index or record lookup is `T | undefined`, so
  guard it, default it, or use `!` only where a length check or loop bound already guarantees it),
  `exactOptionalPropertyTypes` (an optional member that may be set to `undefined` is written `prop?: T | undefined`;
  for a third-party type, leave the key out with a conditional spread), `noPropertyAccessFromIndexSignature`
  (index-signature reads use `obj["key"]`, including `process.env["FOYER_X"]`), the unused-locals and
  unused-parameters checks (prefix an unused parameter with `_`), `noImplicitReturns`, `noImplicitOverride`,
  `noFallthroughCasesInSwitch` and `noUncheckedSideEffectImports`, and reject unreachable code and unused labels
  (`allowUnreachableCode` and `allowUnusedLabels` set to `false`).
  `process.env.NEXT_PUBLIC_*` keeps the dot form, which Next.js needs to inline it, through the declarations in
  `src/types/process-env.d.ts`; declare a new one there.
- An API endpoint is `src/app/api/<path>/route.ts`, a short file copied from any existing endpoint, plus
  `handler.ts`, a `(req: ApiRequest, res: ApiResponse)` handler exported as `withAuth(handler)`. Only `page`, `layout`
  and `route` files become routes, so the handler's test sits next to it as `handler.test.ts`.
- The config is one Nunjucks template at `FOYER_CONFIG_FILE` (default `./foyer.config.jsonc.njk`) that renders to a
  JSONC object with the members `settings`, `services`, `bookmarks`, `widgets`, `docker`, `kubernetes`, `proxmox`,
  `customCss` and `customJs` (plus an ignored `$schema`). Its only template variables are the environment variables
  whose names start with `FOYER_VAR_`, under their full name (`"{{ FOYER_VAR_PLEX_TOKEN }}"`); a variable that is not set fails the render. Users split it with `{% include %}`,
  `{% import %}` and `{% extends %}`, where a path that is not absolute is relative to the including template and an
  absolute path may point anywhere. The loader lives in `src/utils/config/core/`, and
  only its `index.ts` exports are used outside that folder: `loadConfig()` renders the template, parses it with
  `jsonc-parser` and never throws, and `toLoadedConfig()` builds the stored shape. Replacing the loader means
  replacing that folder behind the same exports. `src/utils/config/store.ts` keeps the
  loaded config as one entry (`foyerConfig`) in the cache (`@/utils/cache`), and its getters are async: the first
  `await getConfig(name)`, `getCustomFile(file)`, `getConfigErrors()` or `getConfigHash()` loads the config, only a
  load without errors is stored (a failed one is handed to its readers and its error shows on the dashboard, and the
  next read loads the file again), and `reloadConfigs()`, behind `POST /api/reload` and the footer reload button, replaces the stored config only when the
  new load has no errors. Startup does not load the config. Foyer ships no default config (`foyer init` in
  `src/cli/init.ts` writes a starter folder on request, ported from upstream's `src/skeleton`) and has no YAML config
  and no file watching. Paths in the config (Docker TLS files) are opened as written, never resolved against the
  config file's folder. Docs show config as JSONC, so an upstream YAML example is ported as JSONC with quoted keys.
  Foyer writes nothing into the config folder. The user-facing JSON Schema is
  `src/foyer-config/foyer.schema.json`; keep it in step with
  `src/utils/config/types.ts` and `src/types/service.ts` (`schema.test.ts` checks its members).
- Read environment variables with `getEnv(name)` from `src/utils/env.ts`; it returns `FOYER_<name>`.
  Docker labels and Kubernetes annotations are read only as `foyer.*` and `foyer.arpanrec.com/*`. Foyer does not
  support the legacy `HOMEPAGE_*`, `homepage.*` or `gethomepage.dev/*` names.
- A new server-side dependency that loads native or optional modules at runtime goes in `serverExternalPackages` in
  `next.config.ts`.
- Client components import `useTranslation` from `next-i18next/pages`. `vitest.setup.ts` mocks that
  module: `t(key)` returns the key, and the `common.*` formatters return the raw value, so tests assert on keys and
  plain numbers.
- Only edit English strings in `public/locales/en/common.json`. The other locales come
  from Crowdin.
- Tests sit next to the file they test as `*.test.ts` or `*.test.tsx`. Component tests start with
  `// @vitest-environment jsdom`, since the default environment is `node`.
- Browser code calls the Foyer API only through `apiFetch` from `src/utils/api-fetch.ts`: it is
  the SWR fetcher in `providers.tsx`, and a direct call (a POST, an abort signal) uses it too; never call `fetch`
  there. Server code calls an upstream service only through `httpProxy` from
  `src/utils/proxy/http.ts`.
- All server code logs through `createLogger(label)` from `src/utils/logger.ts` (winston,
  `LOG_LEVEL`, `LOG_TARGETS`), config loading and startup included; never call `console.*` on the server. The log
  folder is `logs` under `dataDir()` from `src/utils/env.ts` (`FOYER_DATA_DIR`, default `/tmp/foyer`),
  never from the config, so the logger works before the config loads; a folder it cannot create leaves console-only
  logging with a warning. The cache (`src/utils/cache/store.ts`) gives each entry its own TTL and has no limit on the
  number or size of entries. A
  process that exits on purpose awaits `closeLogger()` first. Only browser code (client components, `swr-cache.ts`) uses `console`,
  since winston cannot run there. Tests mock `@/utils/logger` to assert on log calls; `vitest.setup.ts` sets
  `LOG_TARGETS=stdout`.
- Pick the level by what the reader should do. `error`: an upstream call or Foyer itself failed, so the widget shows
  an error. `warn`: bad config or a bad request, or anything skipped or replaced by a default because of one; every
  skip of this kind logs a warning. `info`: one-time lifecycle events, such as the config load, and routine retries
  such as logging in again after a session expires. `debug`: detail, such as URLs, full error objects next to an
  `error` line, and expected outcomes such as a ping to a host that is down. Every `warn` and `error` names where it
  comes from: the widget type, service and group, config member, index, or the value that was wrong, never just
  "invalid type". A warning about the config, which only changes on a reload or restart, goes through `warnOnce` from
  `src/utils/warn-once.ts` when the code runs on every request. A test that mocks `@/utils/logger` gives the mock
  `debug`, `info`, `warn` and `error`.
- `docs/src/content/docs/widgets/authoring/` documents `useWidgetAPI`, `Container` and `Block`,
  `WidgetDefinition` and the proxy handlers for contributors. A change to any of them updates the matching guide.
- Foyer does not accept AI-generated pull requests unless the PR states it explicitly
  (`CONTRIBUTING.md`).
