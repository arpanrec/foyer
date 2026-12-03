# Porting the docs

Upstream's docs are a Material for MkDocs site: pages under `docs/`, navigation, redirects and theme in
`mkdocs.yml`, images in `docs/assets/`, and Material's Markdown extensions (admonitions, content tabs, grid cards,
icon shortcodes, attribute lists). Foyer's docs are an Astro Starlight site, the private `@foyer/docs` package of the
pnpm workspace in `docs/`:

| Foyer                                 | What it holds                                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `docs/src/content/docs/`              | Every page. A page's path below this folder is its URL, as upstream's path below `docs/` is        |
| `docs/public/assets/`                 | Images and other files pages link to, served as `/assets/<file>`                                   |
| `docs/astro.config.mjs`               | Site settings, the sidebar, redirects, the edit link, the logo, Mermaid and the link check         |
| `docs/src/content.config.ts`          | The `docs` collection and Starlight's `i18n` collection (`docs/src/content/i18n/en.json`)          |
| `docs/src/styles/custom.css`          | The theme                                                                                          |
| `docs/src/assets/`                    | The header logo, imported by `docs/astro.config.mjs`                                               |
| `docs/package.json`, `pnpm-lock.yaml` | Astro, Starlight and their plugins; `pnpm docs:dev` and `pnpm docs:build` at the root run the site |

Every upstream docs change still lands; only its location and syntax change. Port docs after the application
changes they describe, so a page documents what the code does.

## Where upstream docs files go

| Upstream                                                                                         | Foyer                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/<path>.md`                                                                                 | `docs/src/content/docs/<path>.md`, or `.mdx` where Foyer's page already is one or the page needs Starlight components                                                                                                                      |
| `docs/assets/<file>`                                                                             | `docs/public/assets/<file>`                                                                                                                                                                                                                |
| `nav` in `mkdocs.yml`                                                                            | `sidebar` in `docs/astro.config.mjs`. The service and information widget folders are listed by `autogenerate`, so a new widget page needs no entry. A new page elsewhere gets an entry at the same place in the same section as upstream's |
| the `redirects` plugin's `redirect_maps` in `mkdocs.yml`                                         | `redirects` in `docs/astro.config.mjs`, as `"/<old route>": "/<new route>/"`                                                                                                                                                               |
| any other part of `mkdocs.yml` (theme, palette, features, `markdown_extensions`, plugins, extra) | Leave out. `docs/astro.config.mjs` holds Foyer's own site settings                                                                                                                                                                         |
| `docs/stylesheets/*`, `docs/overrides/*`, `docs/javascripts/*`, `docs/layouts/*`                 | Leave out. Ask the user before carrying a visual change into `docs/src/styles/custom.css`                                                                                                                                                  |
| `docs/CNAME`                                                                                     | Leave out; Foyer's is `docs/public/CNAME`                                                                                                                                                                                                  |
| `pyproject.toml`, `uv.lock`, `requirements*.txt`, `.python-version`                              | Leave out. The docs build needs no Python                                                                                                                                                                                                  |
| a docs workflow step that installs Python or `uv` or runs `mkdocs` or `zensical`                 | Leave out; the docs workflows run `pnpm docs:build` (see the `.github/` rules in [application.md](application.md#files-foyer-owns))                                                                                                        |

`scripts/upstream-changes.sh` maps upstream docs paths by these rules and reports `mkdocs.yml`, the theme files and
the Python files with the kind `site`. A findings file written before Foyer moved its docs names Foyer pages at
`docs/<path>.md` and screenshots under `docs/assets/`; read those as `docs/src/content/docs/<path>.md` and
`docs/public/assets/`.

## Porting a docs change

Nothing from upstream lands in the working tree on its own; every docs change is ported by hand from the diff:

- An upstream edit to a page Foyer has (kind `renamed`): read `git diff "$BASE" "$UP" -- docs/<path>.md` and write
  each hunk into the Foyer page in Starlight's syntax (see [Material to Starlight](#material-to-starlight)), with
  config examples in JSONC (see [Config examples](#config-examples)). The checks in [Verify](#verify) find leftover
  Material syntax.
- An upstream edit to `mkdocs.yml` (kind `site`): read the diff for nav and redirect changes and port them as the
  table above says.
- An upstream page Foyer deleted on purpose (kind `missing`; the findings file lists them) stays out.

### New pages

For a page upstream adds (kind `new`; the script gives its Foyer path), read it with `git show "$UP:docs/<path>.md"`,
write it at `docs/src/content/docs/<path>.md` with the conversions below, and copy any image it adds from
`docs/assets/` to `docs/public/assets/` with `git show "$UP:docs/assets/<file>" > docs/public/assets/<file>`. A new service widget page also gets a link in the list in
`docs/src/content/docs/widgets/services/index.md`, and a new information widget page one in
`docs/src/content/docs/widgets/info/index.md`, in alphabetical order, as an absolute route.

Every page needs `title` and `description` in its front matter, since Starlight's schema requires a title and the
page has no other summary. Starlight renders the title as the page's heading, so a body that starts with a `# `
heading repeating it loses that line.

## Material to Starlight

| Upstream (Material for MkDocs)                                                      | Foyer (Starlight)                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `!!! note`, `!!! info`, `!!! tip`, `!!! warning`, `!!! danger` and an indented body | `:::note`, `:::note`, `:::tip`, `:::caution`, `:::danger`, the body without its indent, then a closing `:::`. A title (`!!! note "Heads up"`) becomes `:::note[Heads up]`. Inside a list item the aside keeps the item's indent          |
| `??? note "Title"` (a collapsible admonition)                                       | `<details><summary>Title</summary>` and the body, then `</details>`, with blank lines around the Markdown body                                                                                                                           |
| `=== "Label"` content tabs                                                          | `<Tabs>` with one `<TabItem label="Label">` per tab, the bodies dedented. The page becomes `.mdx` and imports `{ TabItem, Tabs }` from `@astrojs/starlight/components` after the front matter, as `configs/index.mdx` does               |
| a `<div class="grid cards" markdown>` grid                                          | `<CardGrid>` of `<LinkCard title="..." href="/<route>/" />` in an `.mdx` page, as `installation/index.mdx` does                                                                                                                          |
| icon shortcodes (`:material-*:`, `:simple-*:`, `:octicons-*:`, `:fontawesome-*:`)   | Leave out, or use Starlight's `<Icon>` in an `.mdx` page when the icon carries meaning                                                                                                                                                   |
| a relative link, `[Services](../configs/services.md#icons)`                         | the absolute route with a trailing slash, `[Services](/configs/services/#icons)`; `index.md` maps to its folder (`/configs/`)                                                                                                            |
| an image, `![x](../../assets/a.png)` or `<img src="../../assets/a.png">`            | `/assets/a.png`, with the file in `docs/public/assets/`                                                                                                                                                                                  |
| `{#custom-id}` after a heading, `{ .class }` attribute lists                        | Leave out, and point links at the id Starlight generates: the heading lowercased, spaces to `-`, most punctuation dropped (so `Security & Authentication` becomes `#security--authentication`). The build's link check names a wrong one |
| `hide: [navigation, toc]` front matter                                              | `template: splash`                                                                                                                                                                                                                       |
| `hide: [toc]`                                                                       | `tableOfContents: false`. Starlight cannot hide only the sidebar, so `hide: [navigation]` alone is left out                                                                                                                              |
| `search: exclude: true`                                                             | `pagefind: false`                                                                                                                                                                                                                        |
| `icon:` and `tags:` front matter                                                    | Leave out                                                                                                                                                                                                                                |
| `--8<--` snippet includes                                                           | The included text, written into the page                                                                                                                                                                                                 |
| ` ```mermaid ` blocks                                                               | Keep; `astro-mermaid` renders them                                                                                                                                                                                                       |
| `==mark==`, `^^insert^^`, `++ctrl+c++`                                              | `<mark>`, `<ins>`, `<kbd>Ctrl</kbd>+<kbd>C</kbd>`. `~~strike~~` stays                                                                                                                                                                    |
| raw HTML                                                                            | Stays as written in a `.md` page. An `.mdx` page parses it as JSX: close void tags (`<br />`), and write comments as `{/* */}`, since `<!-- -->` fails the build                                                                         |

## Config examples

Every Foyer config example is JSONC. Convert each upstream `yaml` block by hand, after the branding pass, and check
the result against `src/foyer-config/foyer.schema.json`. An upstream widget page such as

```yaml
widget:
    type: adguard
    url: http://adguard.host.or.ip
    username: admin
    password: password # betterleaks:allow
```

becomes, as in `docs/src/content/docs/widgets/services/adguard-home.md`:

```jsonc
"widget": {
    "type": "adguard",
    "url": "http://adguard.host.or.ip",
    "username": "admin",
    "password": "password", // betterleaks:allow
},
```

The rules:

- A mapping becomes an object and a list becomes an array, with 4-space indentation and a trailing comma after every
  member. Every key and every string is double-quoted, and numbers, booleans and `null` stay as the YAML core schema
  reads them, so a quoted `"5000"` stays a string and `yes` stays the string `"yes"`. Short scalar lists go on one
  line.
- A snippet whose top level is a mapping becomes bare members, such as `"widget": { ... },`, since it is a fragment
  of a service or of the settings object. A whole-file example, the first one on each `docs/src/content/docs/configs/` page, is the
  member's value as written in its own `<member>.jsonc.njk` file, which `foyer.config.jsonc.njk` includes with
  `"<member>": {% include "./<member>.jsonc.njk" %},`. `docs/src/content/docs/configs/services.md` shows the shape.
- `# note` becomes `// note` on the same line. A commented-out `# key: value` becomes `// "key": "value",` inside the
  object it belongs to, and a `...` placeholder becomes a `// ...` comment. Nunjucks renders `{{ }}` inside a JSONC
  comment too, so a commented-out line with a variable goes in a `{# ... #}` Nunjucks comment instead.
- `{{HOMEPAGE_VAR_X}}` in a config example becomes `"{{ FOYER_VAR_X }}"` (or `{{ FOYER_VAR_X | dump }}` when the value
  may hold quotes),
  and `{{HOMEPAGE_FILE_X}}` becomes `{% include X %}` inside a `{% set %}` block, rendered as
  `{{ value | trim | dump }}`. A placeholder inside a Docker label or Kubernetes annotation has no Foyer equivalent:
  leave it out of the example and say the value is written in the label as is.
- Third-party YAML stays YAML: Docker Compose files and their `services:`, `labels:`, `environment:` or `volumes:`
  parts, Kubernetes manifests (including the `volumeMounts` of a config file, with the mount path renamed to
  `.jsonc.njk`), Helm values and other programs' config files (such as `foyer_widget:` in
  `docs/src/content/docs/widgets/services/slskd.md`).
- Upstream YAML sometimes nests a service's keys at the list item's level (`- Emby:` followed by `icon:` at the same
  indent). Nest the keys under the service name.
- A ConfigMap in the docs carries `<name>.jsonc.njk` keys holding JSONC, never an empty string, since an empty
  template does not render to an object.

Prose follows the same mapping: `services.yaml` becomes `services.jsonc.njk` (and likewise for the other names),
"YAML object" or "YAML array" becomes "object" or "array", and advice about YAML indentation, quoting or validators
is left out. Text about `{{HOMEPAGE_VAR_*}}` in config files becomes `FOYER_VAR_*` environment variables in the template, and text
about placeholders in labels or annotations is left out. A config change shows up after the footer reload button or a
restart, so text that says a config edit shows up after a page refresh needs rewording.

Where a findings file and this section disagree about config examples, this section wins.

## Pages Foyer owns

Foyer rewrote some pages instead of converting them. Keep Foyer's copy and carry over only new facts from upstream's
diff:

- `docs/src/content/docs/index.md` is the home page: Starlight's `hero` front matter with the logo, tagline and
  links, the demo image and the line that names Foyer a fork of Homepage. Upstream's inline HTML and styles stay out.
- `docs/src/content/docs/installation/index.mdx` links the install guides with `LinkCard`s.
- `docs/src/content/docs/configs/index.mdx` is Foyer's own page about the config template (members, Nunjucks, environment variables,
  includes, the schema, reloading, errors). Upstream's version describes the YAML files and placeholders, so none of
  its structure applies.
- `docs/src/content/docs/configs/mcp.md` describes the read-only MCP endpoint. Upstream's write tools, write mode and the
  `claude_mcp.png` screenshot stay out.
- `docs/src/content/docs/installation/docker.md`, `kubernetes.md` and `source.md` tell users to create `foyer.config.jsonc.njk`
  first, since Foyer ships no default config and shows an error without one. Upstream text about a `config` folder
  filled on first start stays out.
- The contributor guides in `docs/src/content/docs/widgets/authoring/` describe Foyer's TypeScript widget files,
  `WidgetDefinition`, the proxy handlers and the tests. Carry over an upstream rule or fact; upstream's JavaScript
  examples stay out.

## Verify

Run these after the docs port, with the checks in step 7 of the skill:

````bash
pnpm docs:build                                                           # must pass; fails on a broken internal link or anchor
test ! -e mkdocs.yml && test ! -e pyproject.toml && test ! -e uv.lock && test ! -d docs/assets   # must succeed
find docs -path docs/node_modules -prune -o -path docs/src -prune -o -path docs/dist -prune -o \
    \( -name '*.md' -o -name '*.mdx' \) -print                            # must print nothing: pages live in docs/src/content/docs/
grep -rnE '^\s*(!!!|\?\?\?\+?|===) ' docs/src/content                     # must print nothing: admonitions and tabs
grep -rnE '\]\([^)#:]*\.mdx?(#[^)]*)?\)' docs/src/content                 # must print nothing: relative page links
grep -rnE ':(material|octicons|fontawesome|simple)-[a-z0-9-]+:|\{ *[.#][a-z][^}]*\}$' docs/src/content   # must print nothing
grep -rnE '(src|href)="(\.\./)*assets/|\]\((\.\./)+assets/' docs/src/content   # must print nothing: images are /assets/<file>
grep -rn -A1 '```yaml' docs/src/content | grep -vE '```yaml|^--$'         # review: each block must be third-party YAML
````
