---
name: upstream-pull-tag
description: "Sync Foyer with the latest gethomepage/homepage release. Reads the last ported tag from the newest findings file, looks up the newest upstream tag, runs a preflight script that fails unless dev is clean and level with origin, fetches both tags by URL into refs/upstream/ (no tags, branches or pushes), and ports the diff between them by hand, since git merge is refused on unrelated histories: JavaScript and Pages Router code into Foyer's strict TypeScript App Router layout, Homepage's YAML config into Foyer's Nunjucks JSONC template, new widgets, API routes, tests, package.json, lockfile and locales, and Material for MkDocs docs pages into the Astro Starlight site, with Foyer branding and no compatibility with Homepage's YAML files or HOMEPAGE_* variables. Writes a findings file for the new tag and stops with the port uncommitted on dev for the user to review. Load when the user asks to pull, merge, sync, update from or port an upstream Homepage release, tag or version, even if they only say 'pull upstream'."
metadata:
    version: "0.1.7"
---

# upstream-pull-tag

Foyer is a TypeScript fork of Homepage. Upstream is still JavaScript on the Pages Router, and Foyer has renamed and
rewritten almost every source file (`.js` to `.ts`, `src/pages/` to `src/app/`), and moved every docs page from
`docs/` into an Astro Starlight site (`docs/src/content/docs/`).

Foyer's git history does not contain upstream's: `dev` starts at its own root commit, so `git merge` of an upstream
tag is refused as "unrelated histories" and `git merge-base` finds nothing. A sync never merges. It takes the upstream
tag the last sync ported (recorded in `references/findings/`), diffs upstream from that tag to the newest one, and
ports that diff into Foyer's working tree by hand. `scripts/upstream-changes.sh` maps every changed upstream path to
its Foyer path, which turns the port into a checklist.

Each upstream change belongs to one of the parts below, and each part has its own reference in `references/`:

- [application.md](references/application.md): source files, tests, API endpoints, widgets, the config, and the
  repository files around them (`package.json`, the lockfile, locales, CI).
- [docs.md](references/docs.md): pages under `docs/`, `mkdocs.yml`, `docs/assets/` and the docs site's own files,
  moved from upstream's Material for MkDocs layout into Foyer's Astro Starlight site.

## Lookup

Find the upstream change on the left, then read the section on the right before porting it.

| Upstream changed                                                                                                               | Read                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| anything under `src/pages/`, `src/middleware.js` or a `.js`/`.jsx` file                                                        | [Where upstream files go](references/application.md#where-upstream-files-go), then [Converting](references/application.md#converting-javascript-to-typescript) |
| a new or changed API endpoint (`src/pages/api/`)                                                                               | [Porting an API endpoint](references/application.md#porting-an-api-endpoint)                                                                                   |
| `getServerSideProps`, `next/router`, `_app.jsx`, `_document.jsx`                                                               | [Pages Router to App Router](references/application.md#pages-router-to-app-router)                                                                             |
| a test file (`*.test.js`, `*.test.jsx`, `src/__tests__/`)                                                                      | [Porting a test](references/application.md#porting-a-test)                                                                                                     |
| a new service widget (`src/widgets/<type>/`)                                                                                   | [Porting a widget file](references/application.md#porting-a-widget-file), then [New service widgets](references/application.md#new-service-widgets)            |
| `src/skeleton/*`, `src/utils/config/*`, a loader, a config option                                                              | [YAML config](references/application.md#yaml-config) and [Config behavior to keep](references/application.md#config-behavior-to-keep)                          |
| a new or renamed setting (`settings.yaml`, `docs/configs/settings.md`, a `settings.<key>` read)                                | [YAML config](references/application.md#yaml-config), the "a new setting" row                                                                                  |
| code that uses `CONF_DIR`, `HOMEPAGE_CONFIG_DIR` or joins a path to the config folder                                          | [YAML config](references/application.md#yaml-config), the `CONF_DIR` row                                                                                       |
| `/api/validate`, `/api/hash`, `/api/config/[path]`, `/api/revalidate`, the MCP server                                          | [YAML config](references/application.md#yaml-config) table rows for those files                                                                                |
| `src/components/toggles/revalidate.jsx`, the footer reload button                                                              | [YAML config](references/application.md#yaml-config), the revalidate row                                                                                       |
| a test that mocks `fs.readFileSync` or `js-yaml` to feed config                                                                | [Porting a loader](references/application.md#porting-a-loader)                                                                                                 |
| a page under `docs/`, an image under `docs/assets/`                                                                            | [Where upstream docs files go](references/docs.md#where-upstream-docs-files-go), then [Material to Starlight](references/docs.md#material-to-starlight)        |
| `mkdocs.yml` (nav, redirects, theme), `docs/stylesheets/`, `docs/overrides/`, `pyproject.toml`, `uv.lock`, `requirements*.txt` | [Where upstream docs files go](references/docs.md#where-upstream-docs-files-go)                                                                                |
| `yaml` blocks in docs pages, `docs/index.md`, `docs/configs/index.md`, `docs/configs/mcp.md`, `docs/installation/`             | [Config examples](references/docs.md#config-examples) and [Pages Foyer owns](references/docs.md#pages-foyer-owns)                                              |
| names, images, env vars, labels, links in user-facing text                                                                     | [Branding](#branding)                                                                                                                                          |
| `package.json`, `pnpm-lock.yaml`, locales, `README.md`, `Dockerfile`, `.devcontainer/`, `.github/`, `.pre-commit-config.yaml`  | [Files Foyer owns](references/application.md#files-foyer-owns)                                                                                                 |
| a Node.js version (`engines`, `.nvmrc`, Docker base image)                                                                     | [Config behavior to keep](references/application.md#config-behavior-to-keep)                                                                                   |


## Git scope

A request to run this sync covers these git commands and no others:

- read-only commands: `status`, `diff`, `log`, `show`, `ls-tree`, `ls-remote`, `rev-parse`
- `scripts/preflight.sh`, which fetches `dev` from origin without tags
- `git fetch --no-tags https://github.com/gethomepage/homepage.git +refs/tags/<tag>:refs/upstream/<tag>`, for the last
  ported tag and the newest one. `refs/upstream/` is neither a tag nor a branch namespace, so nothing is created
  that a push would send

Change only the working tree: edit and create files, and delete files with plain `rm`. Never run `git merge` (it is
refused anyway), `git add`, `git rm`, `git commit`, `git restore`, `git checkout`, `git stash`, `git reset`,
`git branch`, `git tag`, or any `git push`. The user reviews the result and commits it.

Keep intermediate files (change lists, release notes) in the session scratchpad, not in the repo. The commands below
call that directory `$SCRATCH`. The one file a sync writes outside the scratchpad is its findings file (step 7).

## 1. Last ported tag and newest tag

The findings from each sync are kept as one file per ported tag in this skill's `references/findings/` folder. The
newest file names the tag the last sync ported:

```bash
FINDINGS=.agents/skills/upstream-pull-tag/references/findings
LAST="$(ls "$FINDINGS" | sort -V | tail -1)"; LAST="${LAST%.md}"          # e.g. v2.8.0
TAG="$(curl -fsSL https://api.github.com/repos/gethomepage/homepage/releases/latest | jq -er .tag_name)"
```

Read the whole `$FINDINGS/$LAST.md` now. It records the tag and its upstream commit, the standing decisions on files
Foyer keeps, drops or owns, the upstream paths that need a hand mapping, open questions, and the checks that proved
the port complete. Apply those decisions without evaluating them again.

If `$TAG` equals `$LAST` (or sorts lower with `sort -V`), Foyer is up to date: report that and stop.

## 2. Preflight

```bash
.agents/skills/upstream-pull-tag/scripts/preflight.sh "$TAG"
```

The script runs every check, prints a `FAIL:` line for each one that fails, and exits 1 if any did. It fails when:

- `HEAD` is not `dev`
- the working tree has uncommitted, staged or untracked changes, or a merge, rebase, cherry-pick or revert is in
  progress
- `dev` has commits not pushed to origin, or origin has commits not pulled into `dev`
- the tag exists locally or on origin

Any failure is a hard stop. Show the user the script's output and leave the fixes to them. Never fix a failure
yourself, even when the fix looks obvious: no checkout or switch, commit, stash, clean, pull, push, rebase, reset or
tag deletion. Run the script again once the user says the fixes are done, and go on only when it exits 0.

## 3. Fetch both tags

```bash
git fetch --no-tags https://github.com/gethomepage/homepage.git \
    "+refs/tags/${LAST}:refs/upstream/${LAST}" "+refs/tags/${TAG}:refs/upstream/${TAG}"
BASE="refs/upstream/${LAST}"
UP="refs/upstream/${TAG}"
git tag -l "$LAST" "$TAG"                 # must print nothing: no local tag was created
git rev-parse "${BASE}^{commit}"          # must match the upstream commit the findings file records for $LAST
```

If the commit does not match the findings file, stop and ask the user which one to diff from.

## 4. Inventory the upstream changes

```bash
git log --no-merges --reverse --format='%h %s' "$BASE..$UP" > "$SCRATCH/upstream-log.txt"
.agents/skills/upstream-pull-tag/scripts/upstream-changes.sh "$BASE" "$UP" > "$SCRATCH/upstream-changes.tsv"
curl -fsSL 'https://api.github.com/repos/gethomepage/homepage/releases?per_page=30' \
    | jq -r '.[] | "## \(.tag_name)\n\(.body)\n"' > "$SCRATCH/upstream-releases.md"
```

Read the release notes for every release after `$LAST` and the commit log to know which features and fixes are
coming. Count the files each commit touches (`git diff-tree --no-commit-id -r --name-only <commit> | wc -l`): a
commit that touches hundreds of files is usually a lint or import-order sweep, which the findings file may already
say to leave out. Each line of `upstream-changes.tsv` is `<status> <upstream path> <foyer path> <kind>`:

| Kind       | Meaning                                                                                         | What to do                                                                                                                                                                                                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `renamed`  | Foyer has the file at another path                                                              | Port upstream's diff into the Foyer path                                                                                                                                                                                                                                                                     |
| `same`     | Foyer has the file at the same path                                                             | Port upstream's diff by hand, keeping Foyer's version of files Foyer owns, and review it for branding                                                                                                                                                                                                       |
| `new`      | Upstream added the file                                                                         | Write the TypeScript version at the Foyer path. A non-code file keeps its path; copy it with `git show "$UP:<path>" > <path>` only when Foyer wants it                                                                                                                                                       |
| `ported`   | Upstream added it, and Foyer already has the target file                                        | Foyer ported it ahead of the release. Compare `git show "$UP:<upstream path>"` with the Foyer file and add what is missing                                                                                                                                                                                   |
| `missing`  | Upstream changed a file Foyer does not have at the mapped path                                  | Look the path up in the findings file: a file Foyer dropped on purpose stays out (mention it in the report if the change looked important); a file Foyer keeps elsewhere goes into the findings' hand-mapping table and gets ported there                                                                    |
| `skeleton` | An upstream default config file (`src/skeleton/*`)                                              | Foyer ships no default config. Port any new option it shows into the schema and types. A changed sample also goes into the matching `MEMBERS` entry (or `custom.css`/`custom.js`) of `foyer init` in `src/cli/init.ts`. See [YAML config](references/application.md#yaml-config)                              |
| `site`     | A file of upstream's MkDocs site: `mkdocs.yml`, the theme files under `docs/`, the Python files | Port what [Where upstream docs files go](references/docs.md#where-upstream-docs-files-go) says to keep, such as a nav entry or a redirect. `<foyer path>` names the Foyer file that takes it, or `-`                                                                                                         |

A status of `D` means upstream deleted the file: delete the Foyer counterpart too, after checking nothing in Foyer
still imports it. `git diff "$BASE" "$UP" -- <upstream path>` shows exactly what upstream changed in one file, and
`git show <commit> -- <upstream path>` shows one commit's part of it.

## 5. Port the changes

Work feature by feature, following the commit log, rather than file by file, so a new widget or setting lands
complete with its tests and docs page. For each commit, read its diff, port the application change first with
[application.md](references/application.md), then its docs with [docs.md](references/docs.md), so the page describes
what the code does. Never replace a Foyer file with upstream's copy or a fresh conversion; apply only upstream's
diff, so Foyer's types, logging and fixes stay. Nothing upstream lands in the working tree unless the port writes it,
so no upstream `.js`, `.jsx` or MkDocs file ever needs deleting.

Run the tests of the area just ported (`pnpm exec vitest run <dir>`) and `pnpm typecheck` after each feature; the
strict checks report most porting mistakes early.

Locales are the one mechanical part: [Files Foyer owns](references/application.md#files-foyer-owns) describes
`scripts/port-locales.py`, which applies upstream's translation changes key by key.

### Branding

Upstream text that reaches users (docs, locale strings, log and error messages) uses Foyer's names: `Homepage` to
`Foyer`, `homepage` to `foyer`, `ghcr.io/gethomepage/homepage` to `ghcr.io/arpanrec/foyer`, `HOMEPAGE_*` variables
to `FOYER_*`, `homepage.*` Docker labels to `foyer.*`, `gethomepage.dev/*` annotations to `foyer.arpanrec.com/*`,
and links to the `gethomepage.dev` docs site to `https://foyer.arpanrec.com`. Keep the names only where the text
means upstream Homepage itself, or links to upstream GitHub issues and pull requests. Foyer does not support the
legacy `HOMEPAGE_*`/`homepage.*`/`gethomepage.dev/*` names in code, so a port never reintroduces a fallback for
them. Config examples in the docs follow [Config examples](references/docs.md#config-examples).


## 6. Verify

Run `pnpm install` and the repo's standard checks (`pnpm typecheck`, `pnpm lint`, `pnpm format`, then
`pnpm format:check`, `pnpm test:coverage`), then `pnpm docs:build`, then `pnpm build` (the port touches the App
Router, which only a full build exercises), then the docs checks in [Verify](references/docs.md#verify) and:

```bash
find src \( -name '*.js' -o -name '*.jsx' \)                              # must print nothing
test ! -e src/skeleton                                                    # must succeed
grep -rnE '\b(settings|services|bookmarks|widgets|docker|kubernetes|proxmox)\.ya?ml\b|HOMEPAGE_(VAR|FILE)_|js-yaml' \
    src docs/src package.json next.config.ts                              # must print nothing
grep -rnE 'checkAndCopyConfig|substituteEnvironmentVars|loadYaml|CONF_DIR|only-allow' src package.json   # must print nothing
grep -rnE 'memory-cache|xml-js|minecraftstatuspinger|compare-versions|tailwind-scrollbar' \
    src package.json next.config.ts tailwind.config.ts                    # must print nothing
test ! -e src/components/toggles/revalidate.tsx                           # must succeed
git diff | grep -E '^\+' | grep -iE 'homepage|gethomepage'                # review: each hit must mean upstream itself
```

Code coverage of the changed code must be 100%: intersect the `git diff -U0` hunks of each changed source file with
the uncovered `DA:` lines and `BRDA:` branches in `coverage/lcov.info`, and add tests until none is left. A line the
port only reformatted counts as changed.

Fix failures caused by the port. Report failures that existed on `dev` before the port instead of fixing them.

## 7. Record findings, stop and report

Write `$FINDINGS/$TAG.md` with the same sections as the previous findings file:

- the port record: tag, upstream commit (full hash, which step 3 of the next sync checks), base tag and its commit,
  releases covered, date, commit and file counts, outcome
- the state after the port, and the tag the next sync diffs from (this one)
- standing decisions: carry over every earlier one that still holds, drop those that no longer apply, add new ones
- upstream paths that `upstream-changes.sh` maps to the wrong Foyer file or reports as `missing` though Foyer has
  them, with the right one (and add them to the script's hand-map table)
- questions left for the user
- checks and shortcuts that saved time, and pitfalls that cost time

The file stays untracked, so `git add -A` puts it in the commit with the port.

Leave everything uncommitted. Report:

- the tag ported and the tag it was diffed from
- the upstream features and fixes ported, grouped by release
- files created, files deleted, and upstream changes left out, each with the reason
- verification results, with the output of anything that failed
- decisions the user needs to make

Then tell the user that `git status` shows the port waiting for review on `dev`, that `git add -A` followed by a
commit finishes it, and that undoing it means `git checkout -- .` for the edited files plus deleting the new
untracked files (list them, the findings file included). The `refs/upstream/*` refs can stay; the next sync reuses
them.
