# Plan 001: Type-check, lint and tests run on every pull request

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- .github docs/architecture.md package.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

Merging to `master` deploys Convex and the Cloudflare Worker to production
(Cloudflare Workers Builds runs `convex deploy` and `pnpm build`). Nothing on
GitHub runs `pnpm typecheck`, `pnpm lint` or `pnpm test` first, so a pull
request with a type error or a failing test can ship. This plan adds one
GitHub Actions workflow that runs the three checks on every pull request and
on pushes to `master`.

## Current state

- There is no `.github/` directory in the repo.
- `package.json` scripts (the checks that already pass locally, 443 tests):

  ```json
  "lint": "eslint .",
  "typecheck": "tsrs --noEmit && tsrs --noEmit -p convex",
  "test": "vp test run",
  "postinstall": "wrangler types --env-file .dev.vars.example && cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs public/",
  ```

- `package.json` pins the toolchain:

  ```json
  "devEngines": { "runtime": { "name": "node", "version": "^24.22.1", "onFail": "download" } },
  "packageManager": "pnpm@12.6.0"
  ```

- `.dev.vars.example`, `convex/_generated/*` and `src/routeTree.gen.ts` are
  tracked in git, so a fresh checkout can install, type-check and test
  without a Convex deployment or any secret. The tests set their own
  `ENCRYPTION_MASTER_KEY`.
- `docs/architecture.md` has a section that describes CI today. The lines to
  update (around line 311):

  ```
  What GitHub actually runs today:

  - There is no `.github/workflows` pipeline. Nothing on GitHub runs `pnpm test` or `pnpm build`.
  ```

  and, a few lines below:

  ```
  `tasks.md` still says each pull request should be green on `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `vp build` before it opens. That is a local habit, not a GitHub requirement.
  ```

- The default branch is `master`.

## Commands you will need

| Purpose   | Command          | Expected on success    |
| --------- | ---------------- | ---------------------- |
| Typecheck | `pnpm typecheck` | exit 0                 |
| Lint      | `pnpm lint`      | exit 0                 |
| Tests     | `pnpm test`      | exit 0, all tests pass |

## Scope

**In scope** (the only files you should modify):

- `.github/workflows/checks.yml` (create)
- `docs/architecture.md` (the two passages quoted above only)

**Out of scope** (do NOT touch):

- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`.
- The Cloudflare Workers Builds settings (they live in the Cloudflare
  dashboard, not the repo).
- Do not add a build step, a deploy step, or any secret to the workflow.

## Git workflow

- Branch: `chore/pr-checks`, cut from `master`.
- One commit. Message style in this repo is a plain sentence, for example
  `Let deploys run on any Node 24 from 24.22.1 up`. Use:
  `Run type-check, lint and tests on every pull request`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Create the workflow

Create `.github/workflows/checks.yml` with exactly this content:

```yaml
name: Checks

on:
  pull_request:
  push:
    branches: [master]

concurrency:
  group: checks-${{ github.ref }}
  cancel-in-progress: true

jobs:
  checks:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      # Reads the pnpm version from "packageManager" in package.json.
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm test
```

**Verify**: `node -e "const s=require('fs').readFileSync('.github/workflows/checks.yml','utf8'); for (const k of ['pnpm install --frozen-lockfile','pnpm typecheck','pnpm lint','pnpm test']) if(!s.includes(k)) throw new Error(k); console.log('ok')"` → prints `ok`

### Step 2: Confirm the three checks pass locally

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

### Step 3: Update the architecture doc

In `docs/architecture.md`, replace the bullet

```
- There is no `.github/workflows` pipeline. Nothing on GitHub runs `pnpm test` or `pnpm build`.
```

with

```
- `.github/workflows/checks.yml` runs `pnpm typecheck`, `pnpm lint` and `pnpm test` on every pull request and on pushes to `master`. It does not build or deploy.
```

and replace the sentence that starts `` `tasks.md` still says each pull request `` with

```
The Checks workflow only blocks a merge once it is marked as a required status check in the GitHub branch protection for `master`.
```

**Verify**: `grep -c "checks.yml" docs/architecture.md` → `1` or more; `grep -c "There is no \`.github/workflows\` pipeline" docs/architecture.md`→`0`

## Test plan

No new tests. The workflow's real verification is its first run on GitHub,
which needs a push; that is the operator's step (see Maintenance notes).

## Done criteria

- [ ] `.github/workflows/checks.yml` exists with the content from Step 1
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `docs/architecture.md` mentions `checks.yml` and no longer says there is no pipeline
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- A `.github/workflows` directory already exists with a workflow that runs these checks.
- Any of the three checks fails locally before you changed anything.
- The quoted passages are not in `docs/architecture.md`.

## Maintenance notes

- **Operator steps after merge** (cannot be done from the repo): open a pull
  request to see the first run pass, then mark `checks` as a required status
  check in the branch protection rule for `master`. Until then the workflow
  reports but does not block.
- If the first run fails at `pnpm install` on the pnpm supply-chain policy or
  on Node download, fix the workflow, not `package.json`.
- If a future test needs a secret or a Convex deployment, give it a fake in
  the test, not a repository secret.
