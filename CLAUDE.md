# Shylog

> Self-hosted, mobile-first PWA for logging scuba dives. One diver per instance (v1 runs two), reached only over Tailscale. SQLite on the server is the source of truth; UDDF is how data arrives (Subsurface imports) and leaves (nightly export).

## General rules

`docs/planning/SPEC.md` is the source of truth for the **backend spec, implementation details, and tech stack**

The Claude Design hi-fi wireframes in `docs/planning/design/hifi/` are the source of truth for the **UI/UX**. `docs/planning/design/NOTES.md` lists where they contradict the spec

- For example, if a field is not shown on the wireframes but is mention in the spec, presume the spec is outdated BUT flag this to the user

- However, follow implementation details in the SPEC, such as to use shadcn components, rather than copying the code of components exactly from the wireframes

The topic docs in `docs/` (and the README) are the public write-up for the owner's portfolio: selective, present tense, with the reasons. A change that alters something one of them describes updates it in the same commit; detail they leave out belongs only in the spec.

**Subsurface as a reference**: Shylog is not a recreation of Subsurface, but Subsurface's open-source code ([subsurface/subsurface](https://github.com/subsurface/subsurface)) is a useful reference. The goal of this project is not to reinvent the wheel, but rather create a dive logging app that suits my needs with an attractive UI. When building Shylog, Claude can check it for ideas or advice on technical problems such as profile scaling, sample handling, UDDF, and dive computer data, so problems it has already solved are not solved again. The profile chart rules in the spec came from `core/profile.cpp` and `profile-widget/`.

## How to read the spec

- Build only what the spec describes. It covers the current design only; its history is kept outside the repo and is not a requirement.
- Everything under **Not in v1** and **Later** is out of scope. Do not scaffold for it beyond what **Instance configuration** requires.
- If the spec contradicts itself, or a design screen contradicts the spec, stop and ask. The spec wins over the design for behaviour; the design wins for layout.

## Stack (all decided)

- pnpm workspace: `apps/web`, `apps/server`, `packages/core`
- Web: React, Vite, TanStack Router, vite-plugin-pwa, shadcn/ui with preset `b1sAmWaNW` (cyan accent and chart colour), Geist font, shadcn charts (Recharts), MapLibre GL JS with a PMTiles extract, Dexie
- Server: Node 24 (LTS), TypeScript, Hono (typed RPC client used by `apps/web`), better-sqlite3 (not `node:sqlite`), @xmldom/xmldom, tsup for the build
- Validation: Zod schemas in `packages/core`, shared by client and server
- Deployment: Docker Compose on the home server, app plus a Tailscale sidecar, HTTPS via Tailscale Serve. The public dive site map (Explore alone, `vite.divesites.config.ts`) is static files on Cloudflare, deployed by wrangler from CI
- Testing: Vitest for unit and integration tests (Dexie code with `fake-indexeddb`, the server with Hono's test client and in-memory better-sqlite3), Playwright for the web app on Chromium and WebKit, and `xmllint` for UDDF XSD validation in CI. `fast-check` property tests are optional, added when a milestone needs them

## Rules that are easy to get wrong

- **Units**: metric in the app; database units per the spec's Units table. Gas fractions are integers in tenths of a per cent (324 = 32.4%), cylinder volumes integers in millilitres. Never compare floats for grouping.
- **Time**: dive times are local wall-clock strings at the site, with no zone or offset. Do not introduce `Date` objects with time zones into storage or ordering.
- **Hand beats computer**: an import never overwrites a hand-entered value, except that a computer's nitrox replaces a hand Nitrox no, and a compared value the import review chose to take from the computer takes it on that paired dive (see For a matched dive in the spec). `field_meta` records the source of each field.
- **Calculations** (SAC, MOD, max PO₂, CNS, OTU, vertical rate, average depth, surface interval) follow Subsurface's code exactly as described in the spec, including its rounding. The spec marks where Shylog departs on purpose (MOD to 0.1 m, hand values in SAC, the 48-hour surface interval cap, CNS capped at 999 %). Max PO₂ setting defaults to 1.4 bar, not Subsurface's 1.6. When unsure, read the referenced function in github.com/subsurface/subsurface rather than inventing a method.
- **Offline**: only new dives (and any sites, regions, people, dive centres, or trips they create) can be created offline, as drafts. Edits to synced data are plain API calls that need a connection. Do not build a general offline op queue.
- **Ids** are client-generated, start with a letter (e.g. `dive-<uuid>`), and are valid UDDF ids.
- **Config**: nothing assumes a single instance. Logins, hostname, origin, data directory, and app name come from env (`SHYLOG_ALLOWED_LOGINS`, `TS_HOSTNAME`, `SHYLOG_ORIGIN`, `SHYLOG_DATA_DIR`, `SHYLOG_APP_NAME`). No hard-coded paths, ports, `container_name`, or named volumes.
- **Security**: checks apply to `/api/*` and `/mcp` only (`/mcp` refuses any `Origin` instead of asking for `X-Shylog`). The dev identity bypass must refuse to start in production.
- **Data safety**: every write is one transaction (an import, one per chunk of 50 dives) and journalled in `ops`, except import previews, which are scratch. Schema changes are numbered migrations preceded by a snapshot.

## UI conventions

- Phone first, used with wet hands: touch targets about 44px below `desk:` (48rem wide with a mouse or trackpad, not width alone), 16px input text, bottom navigation on touch screens, sidebar from `desk:` up. Use `md:` only for layout, such as width caps.
- Sentence case headings, no serif fonts, tabular numerals for figures, one accent colour used sparingly.
- Use Tailwind's colour palette everywhere (shadcn uses it too), unless something specific needs a colour Tailwind doesn't have.
- shadcn components in `apps/web/src/components/ui/` are edited in place, never re-added; see `.claude/rules/shadcn.md`.
- Native date and time inputs on touch screens; from `desk:` up a shadcn Calendar popover and an hours/minutes popover, as native pickers are poor on Windows. `inputmode="decimal"` for decimals, water temperature included (the decimal pad has no minus, so a sub-zero temperature can't be typed, only imported), `inputmode="numeric"` for whole numbers. Accept a comma as the decimal separator.
- Small charts have a table alternative for screen readers. The dive profile and the SAC trend don't, as their tables slowed the charts and chart speed comes first. Sync states each have their own icon (words on You's sync card and for screen readers), not colour alone.
- Statistics, the profile chart and the map are lazy-loaded chunks.

## Workflow

- A milestone is done only when typecheck, lint, and tests pass and its acceptance criteria in `docs/planning/PLAN.md` are met. Show the evidence (test output, screenshots) rather than asserting it.
- For UI work, run the app and take a Playwright screenshot at phone width (390px) to compare with the matching design screen.
- Use conventional commits.
- Do not push without asking.
- Make the call on a question with a clear answer instead of leaving it as "your call" in a PR. Drifting from the boards, the spec or the plan is never a reason against a change on its own: weigh it on its merits and update the docs with it.
- When something can only be checked on the owner's phone (iOS chrome, pickers, haptics), say so before building it and offer a throwaway test first. Code that didn't work on the phone is removed, not left in.
- Git worktrees should be placed in `.claude/worktrees`

## Code Style

- Don't abstract or extract shared code until there are at least two call sites needing it — either two real usages, or one usage plus a second that's definitely coming. A merely hypothetical future usage doesn't justify the abstraction.
- Comment the **why**, not the what. This codebase deliberately keeps reasoning next to the code, so don't strip comments out or leave a non-obvious decision bare.
- Keep a comment block to about three lines, and to the length of the comments already in that file.
