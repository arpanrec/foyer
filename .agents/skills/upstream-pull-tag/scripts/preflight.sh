#!/usr/bin/env bash
# Hard checks to run before porting an upstream tag into foyer. Runs every check, prints each one
# that fails, and exits 1 if any did. The user fixes failures by hand. Apart from a tagless fetch
# of origin/dev, it only reads.
#
# Usage: preflight.sh <tag>
#   tag  the upstream tag about to be ported, e.g. v2.9.0
#
# Fails when:
#   - HEAD is not dev
#   - the working tree is not clean, or a merge, rebase, cherry-pick or revert is in progress
#   - dev has commits to push to origin or to pull from it
#   - the tag exists locally or on origin
set -euo pipefail

branch=dev
remote=origin

tag="${1:?usage: preflight.sh <tag>}"
if ! git check-ref-format "refs/tags/${tag}"; then
    echo "preflight: '${tag}' is not a valid tag name" >&2
    exit 2
fi

failures=0
fail() {
    printf 'FAIL: %s\n' "$*" >&2
    failures=$((failures + 1))
}

in_progress() {
    [[ -e "$(git rev-parse --git-path "$1")" ]]
}

head_branch="$(git symbolic-ref --quiet --short HEAD || true)"
if [[ "$head_branch" != "$branch" ]]; then
    fail "HEAD is ${head_branch:-detached}, not ${branch}"
fi

if [[ -n "$(git status --porcelain --untracked-files=normal)" ]]; then
    fail "the working tree has uncommitted or untracked changes"
fi
if in_progress MERGE_HEAD; then fail "a merge is in progress"; fi
if in_progress rebase-merge || in_progress rebase-apply; then fail "a rebase is in progress"; fi
if in_progress CHERRY_PICK_HEAD; then fail "a cherry-pick is in progress"; fi
if in_progress REVERT_HEAD; then fail "a revert is in progress"; fi

if git fetch --quiet --no-tags "$remote" "+refs/heads/${branch}:refs/remotes/${remote}/${branch}"; then
    if counts="$(git rev-list --left-right --count "refs/heads/${branch}...refs/remotes/${remote}/${branch}")"; then
        read -r ahead behind <<<"$counts"
        if ((ahead > 0)); then fail "${branch} has ${ahead} commit(s) not pushed to ${remote}"; fi
        if ((behind > 0)); then fail "${branch} is missing ${behind} commit(s) from ${remote}/${branch}"; fi
    else
        fail "could not compare ${branch} with ${remote}/${branch}"
    fi
else
    fail "could not fetch ${branch} from ${remote}"
fi

if git rev-parse --quiet --verify "refs/tags/${tag}" >/dev/null; then
    fail "tag ${tag} exists locally"
fi
# --exit-code makes ls-remote exit 2 when no ref matches, so any other non-zero status is an error
rc=0
git ls-remote --exit-code --tags "$remote" "refs/tags/${tag}" >/dev/null || rc=$?
case "$rc" in
0) fail "tag ${tag} exists on ${remote}" ;;
2) ;;
*) fail "could not list tags on ${remote}" ;;
esac

if ((failures > 0)); then
    echo "preflight: ${failures} check(s) failed" >&2
    exit 1
fi
echo "preflight: all checks passed for ${tag}"
