# Portfolio

Dat Tran's portfolio site: motion, 3D and creative-code work, with a few interactive toys.

## Routes

| Route                   | What is there                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/`                     | Homepage: now-playing card, Daily Art card and the Selected work carousel. Below 768px, a stacked carousel. |
| `/work`, `/work/<slug>` | Study index and case studies, in a drawer over the homepage.                                                |
| `/play`, `/play/<slug>` | Daily Art and Stressball Orb.                                                                               |
| `/about`                | Bio and photo.                                                                                              |
| `/design-system`        | Tokens, type and motion. Dev only; 404 in production.                                                       |
| `/dev/*`                | Prototypes and tools. Dev only.                                                                             |

## Stack

Next.js (App Router, Turbopack, Cache Components), React, TypeScript, Tailwind CSS v4, Motion,
three.js, hls.js, MDX, Vitest with Testing Library, ESLint, Prettier, pnpm. Deployed on Vercel.
Media is encoded ahead of time and served from Cloudflare R2.

## Run it

Needs Node 24 (`.nvmrc`) and the pnpm version in `packageManager` (`corepack enable`).

```sh
pnpm install
```

Use local media for development and tests, so nothing is pulled from production storage.
`pnpm post --local` builds renditions into `media/local/` (gitignored) from originals you place in
`media/inbox/`. See [media.md](./docs/design-system/media.md). Then start the dev server:

```sh
MEDIA_ORIGIN=local pnpm dev        # bash
$env:MEDIA_ORIGIN="local"; pnpm dev  # PowerShell
```

The app runs at http://localhost:3000. `pnpm dev:log` writes the output to `.next/dev-server.log`
instead of the terminal.

## Checks

| Command             | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `pnpm lint`         | ESLint                                                               |
| `pnpm typecheck`    | `tsc --noEmit`                                                       |
| `pnpm test`         | Vitest, once. Tests sit next to the code.                            |
| `pnpm build`        | Production build. Do not run it while a dev server is using `.next`. |
| `pnpm format:check` | Prettier, no writes.                                                 |

CI (`.github/workflows/ci.yml`) runs the format check, lint, typecheck, tests and build on pushes to
`main` and on pull requests.

## Where things live

| Path                                                    | What                                                  |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `src/app`                                               | Routes, layouts and `globals.css` (all design tokens) |
| `src/components`, `src/lib`                             | UI and framework-free modules. `@/*` maps to `src/*`. |
| `content/`                                              | Study MDX and media manifests                         |
| `scripts/`                                              | Media pipeline, Daily Art tools, worktree cleanup     |
| [`docs/design-system/`](./docs/design-system/README.md) | Tokens, motion, layout, media, decisions              |
| `specs/`                                                | One short spec per feature                            |
| [`docs/beads.md`](./docs/beads.md)                      | Task tracking. Open work lives in beads (`bd ready`). |

## Theme

Four phases (dawn, day, dusk, night) follow the local clock or the visitor's choice. `data-mode`
and `data-phase` on `<html>` drive the tokens. See [color.md](./docs/design-system/color.md) and
`src/lib/theme.ts`.
