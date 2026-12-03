#!/usr/bin/env bash
# List every file upstream changed between two upstream refs, with the path that file has in foyer.
# Read-only: it runs git diff and ls-tree.
#
# Foyer's git history does not contain upstream's, so nothing here relies on merge bases or renames
# recorded in foyer's history. Paths are mapped by foyer's layout rules plus a table of hand mappings.
#
# Usage: upstream-changes.sh <base-ref> <upstream-ref> [foyer-ref]
#   base-ref      the upstream tag foyer last ported, fetched as refs/upstream/<tag>
#   upstream-ref  the upstream tag to port now, fetched as refs/upstream/<tag>
#   foyer-ref     the foyer branch (default: dev)
#
# Output, tab separated: <upstream status> <upstream path> <foyer path> <kind>
#   kind  renamed  foyer has the file at another path; port the change into <foyer path>
#         same     foyer has the file at the same path
#         new      upstream added it; <foyer path> is where the TypeScript version goes
#         ported   upstream added it, and foyer already has a file at <foyer path>; compare the two
#         missing  upstream changed a file foyer does not have at the mapped path: foyer dropped it on
#                  purpose, or keeps it somewhere the rules do not know. Check the findings file
#         skeleton an upstream default config file (src/skeleton/*); foyer ships none, so <foyer path> is -
#         site     a file of upstream's MkDocs site (mkdocs.yml, the docs theme files, the Python files);
#                  <foyer path> is the file that takes what foyer keeps of it, or -
set -euo pipefail

base="${1:?usage: upstream-changes.sh <base-ref> <upstream-ref> [foyer-ref]}"
upstream_ref="${2:?usage: upstream-changes.sh <base-ref> <upstream-ref> [foyer-ref]}"
foyer_ref="${3:-dev}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

git -c core.quotePath=false ls-tree -r --name-only "$foyer_ref" >"$tmp/foyer-files"

# Upstream files whose foyer counterpart the layout rules cannot derive
cat >"$tmp/hand-map" <<'EOF'
src/pages/_app.jsx	src/app/providers.tsx
src/pages/_document.jsx	src/app/layout.tsx
src/pages/index.jsx	src/app/dashboard.tsx
src/pages/auth/signin.jsx	src/app/auth/signin/sign-in.tsx
src/pages/robots.txt.js	src/app/robots.txt/route.ts
src/pages/site.webmanifest.jsx	src/app/site.webmanifest/route.ts
src/pages/browserconfig.xml.jsx	src/app/browserconfig.xml/route.ts
src/middleware.js	src/proxy.ts
src/utils/mcp/homepage-mcp.js	src/utils/mcp/foyer-mcp.ts
src/__tests__/pages/_document.test.jsx	src/app/layout.test.tsx
src/__tests__/pages/index.test.jsx	src/app/dashboard.test.tsx
src/__tests__/pages/auth/signin.test.jsx	src/app/auth/signin/sign-in.test.tsx
src/__tests__/pages/api/auth-boundary.test.js	src/app/api/auth-boundary.test.ts
src/__tests__/pages/api/services/proxy-request-shaping.test.js	src/app/api/services/proxy/request-shaping.test.ts
docs/installation/k8s.md	docs/src/content/docs/installation/kubernetes.md
EOF

git -c core.quotePath=false -c diff.renameLimit=10000 diff -M --name-status "$base" "$upstream_ref" |
    awk -F'\t' -v handmap="$tmp/hand-map" -v foyer="$tmp/foyer-files" '
        BEGIN {
            while ((getline line < handmap) > 0) { split(line, p, "\t"); mapped[p[1]] = p[2] }
            while ((getline line < foyer) > 0) have[line] = 1
        }
        # Where an upstream file goes, by the foyer layout rules
        function guess(path,    out, mdx) {
            if (path in mapped) return mapped[path]
            out = path
            if (out ~ /^src\/__tests__\/pages\/api\//) {
                sub(/^src\/__tests__\/pages\/api\//, "src/app/api/", out)
                sub(/(\/index)?\.test\.jsx?$/, "/handler.test.ts", out)
            } else if (out ~ /^src\/pages\/api\//) {
                sub(/^src\/pages\/api\//, "src/app/api/", out)
                sub(/(\/index)?\.jsx?$/, "/handler.ts", out)
            } else if (out ~ /^src\// && out !~ /^src\/skeleton\//) {
                if (out ~ /\.jsx$/) sub(/\.jsx$/, ".tsx", out)
                else sub(/\.js$/, ".ts", out)
            } else if (out ~ /^docs\/assets\//) {
                sub(/^docs\/assets\//, "docs/public/assets/", out)
            } else if (out ~ /^docs\/.*\.md$/) {
                sub(/^docs\//, "docs/src/content/docs/", out)
                mdx = out; sub(/\.md$/, ".mdx", mdx)
                if (!(out in have) && (mdx in have)) out = mdx
            }
            return out
        }
        # Where a file of the upstream MkDocs site goes, or "" for any other file
        function site(path) {
            if (path == "mkdocs.yml") return "docs/astro.config.mjs"
            if (path ~ /^docs\/stylesheets\//) return "docs/src/styles/custom.css"
            if (path ~ /^docs\/(overrides|javascripts|layouts)\// || path ~ /^requirements[^\/]*\.txt$/ ||
                path == "pyproject.toml" || path == "uv.lock" || path == ".python-version") return "-"
            return ""
        }
        function classify(status, path,    target) {
            # foyer ships no default config
            if (path ~ /^src\/skeleton\//) return "-\tskeleton"
            # foyer builds its docs with Astro Starlight, not MkDocs
            target = site(path)
            if (target != "") return target "\tsite"
            target = guess(path)
            if (target == path && (path in have)) return path "\tsame"
            if (target in have) return target "\t" (status == "A" ? "ported" : "renamed")
            if (status == "A") return target "\tnew"
            return target "\tmissing"
        }
        {
            status = substr($1, 1, 1)
            # an upstream rename: report the old path as deleted and the new one as added
            path = (status == "R" || status == "C") ? $3 : $2
            if (status == "R") print "D\t" $2 "\t" classify("D", $2)
            print (status == "R" || status == "C" ? "A" : status) "\t" path "\t" classify(status == "R" || status == "C" ? "A" : status, path)
        }
    '
