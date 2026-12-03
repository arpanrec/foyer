---
name: debug-page
description: "Rules for adding or changing a Foyer debug page, a read-only server-rendered page that shows internal state for troubleshooting. Every debug page lives in its own folder under src/app/debug and nothing about it exists anywhere else in the repository. Load before creating, editing, moving or deleting a debug page."ss
metadata:
    version: "0.1.7"
---

# debug-page

A debug page is a read-only view of internal state. It is a developer tool, not a feature.

## Where it lives

- Each page is a folder `src/app/debug/<name>/`. Everything the page needs sits in that folder: `page.tsx`, helper
  modules such as `debug.ts`, and the tests next to them as `*.test.ts` and `*.test.tsx`.
- Nothing about a debug page exists outside `src/app/debug/`. That rules out:
    - API routes, including a `src/app/api/debug/` route. Read the data in the page's server component or in a
      helper in the page folder (start the helper with `import "server-only"`).
    - Config members, settings keys, environment variables, types in `src/foyer-config/` or `src/types/`, and entries
      in `src/utils/config/`.
    - Edits to `src/proxy.ts`, `next.config.ts`, `package.json` scripts, workflows, or the Dockerfile.
    - Navigation links, footer entries, or any component outside the folder that points at the page.
    - Strings in `public/locales/`. Write the page's text as plain English literals in the page.
    - Docs pages, `docs/astro.config.mjs`, `README.md`, `AGENTS.md`, other skills, comments elsewhere, or helpers in
      `src/test-utils/`. No other file names a debug page.
- Code a debug page needs from the rest of the app is imported, never changed for it. If the data is not reachable
  without changing code outside the folder, tell the user instead of changing it.

## How it is built

- A server component with `export const dynamic = "force-dynamic"`, so every request reads the state again.
- The first statement in the page is `await requirePageAuth("/debug/<name>")`, imported from `@/utils/app-auth`.
- Read-only: no actions, no forms, no request that changes state.
- Nothing is redacted. A debug page shows keys and values exactly as stored, session values, tokens, passwords and
  keys included. It leaks secrets by design and is not meant for production use.
- Large values are cut at a limit and values that cannot be shown as text get a short note.
- Tests mock `server-only`, `@/utils/app-auth` and the helper, as the tests of the pages already in `src/app/debug/` do.
