---
title: Building Foyer
description: Build Foyer for production and as a Docker image.
---

Foyer builds as the production build that `pnpm start` runs and as the Docker image. Every build uses Node.js 26.14.0, pnpm 12.28.0 and the dependencies from `pnpm install`. Install pnpm 12.28.0 first; it downloads Node.js 26.14.0 when the installed Node.js differs. See [Getting Started](/widgets/authoring/getting-started/) for the development server, linting and tests.

## Production build

```bash
pnpm build
```

`pnpm build` runs `next build --webpack` into `.next/` with the standalone output, which the Docker image runs. [Source Installation](/installation/source/) shows how to run it with `pnpm start`.

The dashboard footer shows a version, a git revision and a build time, which Next.js fixes in the build. Set them with the variables in [Build variables](#build-variables):

```bash
NEXT_PUBLIC_VERSION=1.2.3 NEXT_PUBLIC_REVISION="$(git rev-parse HEAD)" \
    NEXT_PUBLIC_BUILDTIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)" pnpm build
```

## Docker image

The `Dockerfile` builds the app in a builder stage and copies the standalone output into a small runtime image. The same values go in as build arguments, listed with the variables in [Build variables](#build-variables):

```bash
docker buildx build . \
    --build-arg VERSION="$(jq -r .version package.json)" \
    --build-arg REVISION="$(git rev-parse HEAD)" \
    --build-arg BUILDTIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    -t foyer:local
```

A pipeline that builds the app in an earlier step can pass `--build-arg CI=true` to reuse that build; see `CI` in [Build variables](#build-variables).

## Build variables

These are read while Foyer is built, by `pnpm build` or the Docker image build, and are fixed in the build from then on. Setting them on a running server has no effect; change them and build again. The variables a running server reads are in [Environment Variables](/configs/environment-variables/).

| Variable                  | Docker build argument | Default                     | Description                                                                                                                                                                                                                                                        |
| ------------------------- | --------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_VERSION`     | `VERSION`             | `dev`                       | Version shown in the dashboard footer, and sent as `foyer/<version>` in the `User-Agent` of outbound requests such as feeds, images, streams, calendars and releases. `dev`, `main` and `nightly` show as plain text; any other value links to its GitHub release. |
| `NEXT_PUBLIC_REVISION`    | `REVISION`            | `dev`                       | Git revision shown in the footer, cut to its first 7 characters.                                                                                                                                                                                                   |
| `NEXT_PUBLIC_BUILDTIME`   | `BUILDTIME`           | the date the page is viewed | Build time shown in the footer as a date. A value that is not a date, such as `dev`, is shown as written.                                                                                                                                                          |
| `CI`                      | `CI`                  | unset                       | Docker build only. `true` skips `pnpm install` and `pnpm build` in the image and uses the `.next/standalone/` and `.next/static/` folders from the build context, built beforehand with a plain `pnpm build`.                                                      |
| `NEXT_TELEMETRY_DISABLED` | none                  | unset                       | Set to `1` to turn off Next.js telemetry. The Dockerfile sets it for the image build.                                                                                                                                                                              |

## Docs site

The docs are an [Astro Starlight](https://starlight.astro.build/) site in `docs/`, a pnpm workspace package that `pnpm install` at the repository root installs along with the app. The pages are Markdown files under `docs/src/content/docs/`, and images go in `docs/public/assets/`. It uses the same Node.js and pnpm versions as the app.

```bash
pnpm docs:dev      # http://localhost:4321, rebuilds on change
pnpm docs:build    # static site in docs/dist/, fails on a broken internal link
```
