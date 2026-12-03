---
name: downstream-github
description: "Refresh the GitHub-facing copy of Foyer's dev branch. Foyer's export.sh script checks that the local checkout is a clean dev level with origin, stops if the target folder next to the repository exists, makes a fresh single-branch clone of github.com/arpanrec/foyer (branch dev), deletes every tracked file in the clone, unpacks a git archive of the local dev over it, removes the Gitea Actions workflows in .gitea and every debug page under src/app/debug, and runs the install, typecheck, lint, test and format checks (plus the docs build when docs changed). The agent then checks that the GitHub workflows from dev's .github still run only on github.com and match package.json scripts and the Dockerfile build arguments, reads the check results, hands the user a squash merge commit message written from the clone's git diff, and asks whether to delete the clone. Load when the user asks to update, sync, refresh or check the downstream or GitHub copy of Foyer."
metadata:
    version: "0.1.7"
---

# downstream-github

The GitHub repository's `dev` branch is a 1:1 copy of the local `dev`, minus the Gitea-only `.gitea/` folder (the Gitea Actions workflows) and every debug page under `src/app/debug/` (a debug page leaks
internal state by design and is not meant for production use). The GitHub Actions
workflows and `dependabot.yml` live in dev's `.github/` and are exported like every other file. Every other file,
including `.gitignore`, `.dockerignore`, `.prettierignore`, `Dockerfile`, `next.config.ts`, `.codecov.yml` and the
docs, is byte for byte what local dev has. The copy is refreshed by replacing
the clone's tree with local dev's tree, so local history never enters GitHub's; the user merges the result with a
squash merge. The work happens in a separate clone, and the current checkout is never modified.

## Steps

1. Run the script from the local dev checkout:

    ```bash
    bash .agents/skills/downstream-github/scripts/export.sh
    ```

    The script runs these in order and stops at the first failure:
    1. Fails unless the current branch is `dev`, the working tree is clean, and local `dev` equals `origin/dev`
       (nothing to push or pull).
    2. Fails if `<repo>-github`, next to the repository, already exists. The user deletes that folder by hand; the
       script and the agent never do.
    3. Clones `https://github.com/arpanrec/foyer.git` into that folder with `--single-branch --branch dev`. Fails if
       the clone fails.
    4. Exports local `HEAD` with `git archive --format=tar` into a scratch folder.
    5. Deletes every file `git ls-files` lists in the clone.
    6. Unpacks the archive into the clone.
    7. Deletes `.gitea/` and `src/app/debug/`.
    8. Prints the clone path, the dev commit exported, and `git status` and `git diff --stat`.
    9. Runs `git config --local core.hooksPath .git-hooks` in the clone when it has an executable
       `.git-hooks/pre-commit`, so commits made there run the Betterleaks scan. Fails if the command fails.
    10. Runs `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`,
        `patch-coverage.mjs` and `pnpm format:check` in the clone, plus `pnpm docs:build` when `docs/` changed. `patch-coverage.mjs` counts the covered share of the lines under `src/` changed against GitHub's
        `dev` the way Codecov's `codecov/patch` status does, lists the lines that never run or have a branch that is
        not taken, and fails below 90% (the 100% target less the 10% threshold in `.codecov.yml`). Every
        check runs even if an earlier one fails. It prints a pass, FAIL or skip line for each and exits non-zero if
        any failed.
    11. Runs `git remote set-branches origin '*'` and `git fetch --all --tags --prune` in the clone, so every GitHub
        branch and tag is tracked. This runs after the check summary, even when a check failed.

    Nothing is staged or committed. The agent does not run the checks itself. Report any error or failed check to
    the user without hiding it, and stop for a failure in steps 1 to 9. Work only inside the clone from here on.

2. Keep the export as it is. Every changed file in `git diff HEAD` is a dev change and stays, including every change
   under `.github/`. Do not restore GitHub's version of any file.

3. Check that the workflows in `.github/workflows/` still fit dev. Never edit them in the clone: report each
   mismatch to the user, who fixes it in dev, and run the export again after that change reaches `origin/dev`:
    - Every job has an `if:` that starts with
      `github.server_url == 'https://github.com' && github.repository == 'arpanrec/foyer'`, so it never runs on Gitea
      or a fork.
    - Every `pnpm` script or command a workflow runs (`lint`, `build`, `vitest run`, `pnpm install`) exists in
      `package.json`; the Node.js and pnpm versions satisfy `engines` and `devEngines`.
    - The Docker build passes the build arguments the `Dockerfile` declares (`CI`, `BUILDTIME`, `VERSION`,
      `REVISION`) and the metadata labels still resolve.
    - The docs jobs run `pnpm docs:build` and publish `docs/dist`, the folder Astro writes the site to.

4. Take the check results from the script output.

5. Give the user the squash merge commit message, in a code block, in Conventional Commits form. Write it from the
   real change: run `git diff HEAD` in the clone and describe what
   the diff does, as if a person had made that change in the GitHub repository. Pick the type and scope from the diff
   (`feat`, `fix`, `docs`, `build`, `refactor` and so on), and use one body line per notable change. A diff with
   several unrelated changes gets the type of the most important one. The message never mentions dev, a sync, an
   export, an upstream or downstream repository, or a commit SHA from the local checkout. Do not commit or push; the
   user does that, and only when they ask.

6. Report the clone path, any workflow mismatch and the check results, then ask whether to delete the clone folder once
   the user has finished with it. Delete it (`rm -rf` on that exact path) only after a yes.

## Rules

- Never run the script's deletions, `git rm` or the formatter in the original checkout.
- Never delete anything other than `.gitea/` and `src/app/debug/`, and never change a file after the export. `CONTRIBUTING.md` keeps its pull request policy.
- Never delete an existing `<repo>-github` folder to make the script pass.
