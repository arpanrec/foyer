#!/usr/bin/env bash
# Rebuild the GitHub-facing copy of dev in a fresh clone of the GitHub repository.
# Run from the dev checkout. Leaves everything uncommitted and unstaged for review.
set -euo pipefail

GITHUB_URL=https://github.com/arpanrec/foyer.git
GITHUB_BRANCH=dev

SRC=$(git rev-parse --show-toplevel)
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
DST="$(dirname "$SRC")/$(basename "$SRC")-github"

die() {
    echo "error: $*" >&2
    exit 1
}

# 1. The export is `git archive HEAD`, so HEAD must be a clean dev with nothing to push or pull.
cd "$SRC"
git fetch origin || die "could not fetch origin"
[ "$(git rev-parse --abbrev-ref HEAD)" = dev ] || die "the current branch is not dev"
[ -z "$(git status --porcelain)" ] || die "the dev working tree is not clean"
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/dev)" ] || die "local dev and origin/dev differ, push or pull first"
DEV_SHA=$(git rev-parse HEAD)

# 2. The target folder is never reused or deleted by this script.
[ -n "$DST" ] && [ "$DST" != "$SRC" ] && [ "$DST" != / ] || die "refusing to use clone path '$DST'"
[ ! -e "$DST" ] || die "$DST exists, delete it by hand and run again"

# 3. Fresh single-branch clone of the GitHub repository.
git clone --single-branch --branch "$GITHUB_BRANCH" "$GITHUB_URL" "$DST" || die "could not clone $GITHUB_URL"

# 4. Export dev's tracked files, kept outside both trees.
SCRATCH=$(mktemp -d)
trap 'rm -rf "$SCRATCH"' EXIT
git archive --format=tar HEAD -o "$SCRATCH/export.tar"

cd "$DST"
echo "dev:        $DEV_SHA"
echo "github dev: $(git rev-parse HEAD)"

# 5. Remove everything the clone tracks, then drop the directories that leaves empty.
git ls-files -z | xargs -0 rm -f --
find . -mindepth 1 -type d -empty -not -path './.git' -not -path './.git/*' -delete

# 6. Place dev's files.
tar -xf "$SCRATCH/export.tar"

# 7. Remove the Gitea Actions workflows; GitHub runs the ones in .github.
rm -rf .gitea

# Remove every debug page; they leak internal state by design and are not meant for production use.
rm -rf src/app/debug

# 8. Report what is left to review. Nothing is staged or committed.
echo
echo "clone: $DST"
echo "exported from dev: $DEV_SHA"
git status --short | head -n 50
echo
git diff HEAD --stat | tail -n 20

# 9. Turn on the Betterleaks hook in the clone when it has one, so a commit made there runs it.
if [ -x .git-hooks/pre-commit ]; then
    echo
    echo "==> hooks: git config --local core.hooksPath .git-hooks"
    git config --local core.hooksPath .git-hooks || die "could not set core.hooksPath"
fi

# 10. Run the checks. Every check runs even when an earlier one fails; the summary lists the results.
RESULTS=()
FAILED=0
run_check() {
    local name=$1
    shift
    echo
    echo "==> $name: $*"
    if "$@"; then
        RESULTS+=("pass  $name")
    else
        RESULTS+=("FAIL  $name")
        FAILED=1
    fi
}

run_check install pnpm install --frozen-lockfile
run_check typecheck pnpm typecheck
run_check lint pnpm lint
run_check test:coverage pnpm test:coverage
run_check patch-coverage node "$SCRIPT_DIR/patch-coverage.mjs"
run_check format:check pnpm format:check
if [ -n "$(git status --porcelain -- docs)" ]; then
    run_check docs-build pnpm docs:build
else
    RESULTS+=("skip  docs-build (docs unchanged)")
fi

echo
echo "check results:"
printf '  %s\n' "${RESULTS[@]}"

# 11. Track and fetch every GitHub branch and tag in the clone. Runs even when a check failed.
git remote set-branches origin '*' && git fetch --all --tags --prune || die "could not fetch every branch and tag"
[ "$FAILED" -eq 0 ] || die "one or more checks failed"
