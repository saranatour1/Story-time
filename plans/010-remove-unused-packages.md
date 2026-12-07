# Plan 010: Packages nothing imports are no longer installed

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git status --short package.json pnpm-lock.yaml pnpm-workspace.yaml`
> When this plan was written, `package.json` and `pnpm-lock.yaml` had an
> **uncommitted dependency bump** in the working tree on top of commit
> `9e995ea`. Work on top of whatever state the operator gives you (bump
> committed or not), and check the "Current state" excerpts against it; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9e995ea` plus the uncommitted bump, 2026-11-10

## Why this matters

Three packages in `dependencies` are not imported by any source file:
`jspdf` (the journal PDF was rewritten by hand in
`src/components/journal/pdf-book.ts`; a test even asserts `jspdf` is not
imported), `@tanstack/react-devtools` and `@tanstack/react-router-devtools`.
They add install weight and their own transitive packages (`jspdf` brings
`canvg`, `html2canvas`, `dompurify` and `core-js`), which is where dependency
advisories tend to come from. Removing them changes nothing the app does.

## Current state

- `package.json`, under `"dependencies"`:

  ```json
  "@tanstack/react-devtools": "0.10.13",
  ...
  "@tanstack/react-router-devtools": "1.167.2",
  ...
  "jspdf": "^4.2.1",
  ```

- Evidence they are unused: `grep -rn "jspdf\|react-devtools\|router-devtools" src vite.config.ts`
  prints exactly one line, a test asserting the absence:

  ```
  src/lib/page-load.test.ts:54:    expect(exp).not.toContain('from "jspdf"');
  ```

- `vite.config.ts` imports `devtools` from `@tanstack/devtools-vite`. That is
  a different package, in `devDependencies`. Leave it alone.
- `pnpm-workspace.yaml`:

  ```yaml
  allowBuilds:
    core-js: false
    esbuild: true
    lightningcss: true
    workerd: true
  ```

  `core-js` is installed only because of `jspdf`.

- Package manager: pnpm 12.6.0 (`"packageManager"` in `package.json`).
  `postinstall` runs `wrangler types` and copies a MapLibre worker file into
  `public/`; both are expected and harmless.

## Commands you will need

| Purpose   | Command                  | Expected on success                          |
| --------- | ------------------------ | -------------------------------------------- |
| Remove    | `pnpm remove <packages>` | exit 0, lockfile updated                     |
| Typecheck | `pnpm typecheck`         | exit 0                                       |
| Lint      | `pnpm lint`              | exit 0                                       |
| Tests     | `pnpm test`              | exit 0                                       |
| Build     | `pnpm build`             | exit 0 (writes `dist/`, which is gitignored) |

## Scope

**In scope** (the only files you should modify):

- `package.json`
- `pnpm-lock.yaml` (only through `pnpm remove` / `pnpm install`)
- `pnpm-workspace.yaml` (the `core-js` line only)

**Out of scope** (do NOT touch):

- `@tanstack/devtools-vite`, `@tanstack/router-cli` and every other package:
  no version bumps, no other removals.
- `src/lib/page-load.test.ts` — keep the assertion that `jspdf` is not imported.
- `clsx`, `tailwind-merge`, `cn` — two class-merge helpers are in use; that
  is a separate, larger change.

## Git workflow

- Branch: `chore/remove-unused-packages`, cut from wherever the operator
  says (the bump may need committing first; ask if `git status` shows
  uncommitted changes in `package.json` that are not yours).
- One commit, plain-sentence message, for example:
  `Drop jspdf and the TanStack devtools packages nothing imports`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Confirm they are unused

**Verify**: `grep -rn "jspdf\|@tanstack/react-devtools\|@tanstack/react-router-devtools" src convex vite.config.ts vitest.config.ts eslint.config.js`
→ exactly one line, `src/lib/page-load.test.ts` asserting `not.toContain('from "jspdf"')`.

### Step 2: Remove them

Run:

```bash
pnpm remove jspdf @tanstack/react-devtools @tanstack/react-router-devtools
```

**Verify**: `grep -c "jspdf\|react-devtools\"\|react-router-devtools" package.json` → `0`

### Step 3: Drop the `core-js` build rule if `core-js` is gone

Run `pnpm why core-js`.

- If it prints no dependents, delete the line `  core-js: false` from
  `allowBuilds` in `pnpm-workspace.yaml`, then run `pnpm install`.
- If something still depends on `core-js`, leave the line and say so in your report.

**Verify**: `pnpm install --frozen-lockfile` → exit 0 with no changes needed.

### Step 4: Full checks, including a build

**Verify**: `pnpm typecheck && pnpm lint && pnpm test && pnpm build` → exit 0

## Test plan

No new tests. The build in Step 4 is the check that nothing loaded these
packages indirectly.

## Done criteria

- [ ] The three packages are absent from `package.json`
- [ ] `pnpm install --frozen-lockfile` exits 0
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` exits 0
- [ ] `git diff --stat` touches only `package.json`, `pnpm-lock.yaml` and (maybe) `pnpm-workspace.yaml`
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- Step 1 finds any other import of these packages.
- `pnpm build` fails after the removal with an error naming a devtools
  package (then `@tanstack/devtools-vite` needs one of them at build time;
  put that one back with `pnpm add` at the version quoted above and report).
- `pnpm remove` changes the resolved version of unrelated packages in a way
  that makes a check fail.

## Maintenance notes

- Left for later, on purpose: after the bump, `@tanstack/router-cli`
  (`^1.167.46`) resolves a newer route generator than the pinned
  `@tanstack/react-start` uses, so `pnpm generate-routes` and `vp build` can
  be two generator versions writing `src/routeTree.gen.ts`. Realign when the
  TanStack pins are next bumped together.
- Also left: `@cloudflare/vite-plugin` and `wrangler` resolve to two
  different `workerd` versions after the bump.
