# Plan 012: The seed guard refuses the current production deployment by name

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/seed.ts convex/tests/seed.test.ts docs/byo-backend.md tasks.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

`seed:japan` writes a ten-day demo trip into an account. It must never run
on production, so it has two guards: it refuses when the deployment's URL
contains the production deployment's name, and it refuses unless
`CONVEX_DEPLOYMENT` starts with `dev:`. Production moved on 2026-10-12 from
the US deployment `strong-stoat-772` to the EU deployment
`knowing-akita-405`, but the first guard still names the old one, so today
only the second guard protects production. `tasks.md` lists this as an open
chore. This plan names both deployments.

## Current state

- `convex/model/seed.ts` (around lines 18–40):

  ```ts
  const PROD_DEPLOYMENT = "strong-stoat-772";

  // ... readEnv ...

  // Refuses unless this is a dev deployment that said so, and not production
  // even if that variable was copied onto it.
  const assertDevDeployment = (): void => {
    const site = readEnv("CONVEX_SITE_URL") ?? "";
    const cloud = readEnv("CONVEX_CLOUD_URL") ?? "";
    if (site.includes(PROD_DEPLOYMENT) || cloud.includes(PROD_DEPLOYMENT)) {
      throw new Error("seed:japan does not run on the production deployment.");
    }
    const deployment = readEnv("CONVEX_DEPLOYMENT");
    if (deployment === undefined || !deployment.startsWith("dev:")) {
  ```

- `convex/tests/seed.test.ts`, in the test "seed:japan requires a dev
  deployment and the account you name":

  ```ts
  process.env.CONVEX_DEPLOYMENT = "prod:strong-stoat-772";
  await expect(t.mutation(internal.model.seed.japan, { userId: older })).rejects.toThrow(
    /dev deployment/,
  );
  // ...
  process.env.CONVEX_DEPLOYMENT = "dev:test";
  process.env.CONVEX_SITE_URL = "https://strong-stoat-772.convex.site";
  await expect(t.mutation(internal.model.seed.japan, { userId: older })).rejects.toThrow(
    /production/,
  );
  delete process.env.CONVEX_SITE_URL;
  ```

- `tasks.md` line 7 states production is Convex `production-eu`,
  `knowing-akita-405`, Ireland; its site URL has the form
  `https://knowing-akita-405.eu-west-1.convex.site`. The old US deployment
  `strong-stoat-772` is empty and may be deleted. The same line ends with:
  `Still naming the old deployment: the seed guard (\`convex/model/seed.ts\`) and \`docs/byo-backend.md\`.`
- `docs/byo-backend.md` line 7:

  ```
  The hosted setup (`strong-stoat-772` plus the `story-time-media` R2 bucket) keeps working exactly as it does today. These rules exist to make sure of that.
  ```

## Commands you will need

| Purpose    | Command                               | Expected on success |
| ---------- | ------------------------------------- | ------------------- |
| Seed tests | `pnpm test convex/tests/seed.test.ts` | all pass            |
| Typecheck  | `pnpm typecheck`                      | exit 0              |
| Lint       | `pnpm lint`                           | exit 0              |
| All tests  | `pnpm test`                           | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/seed.ts` (the constant and the `if` that uses it)
- `convex/tests/seed.test.ts` (the one test quoted above)
- `docs/byo-backend.md` (line 7)
- `tasks.md` (the trailing sentence of item 1)

**Out of scope** (do NOT touch):

- The second guard (`CONVEX_DEPLOYMENT` must start with `dev:`).
- The seed data itself.
- Any deployment, environment variable or dashboard.

## Git workflow

- Branch: `chore/seed-guard-eu-production`, cut from `master`.
- One commit, plain-sentence message, for example:
  `The seed guard names the EU production deployment`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Extend the test

In `convex/tests/seed.test.ts`, directly after the existing
`delete process.env.CONVEX_SITE_URL;` line that follows the `/production/`
assertion, add:

```ts
process.env.CONVEX_SITE_URL = "https://knowing-akita-405.eu-west-1.convex.site";
await expect(t.mutation(internal.model.seed.japan, { userId: older })).rejects.toThrow(
  /production/,
);
delete process.env.CONVEX_SITE_URL;
process.env.CONVEX_CLOUD_URL = "https://knowing-akita-405.eu-west-1.convex.cloud";
await expect(t.mutation(internal.model.seed.japan, { userId: older })).rejects.toThrow(
  /production/,
);
delete process.env.CONVEX_CLOUD_URL;
```

**Verify**: `pnpm test convex/tests/seed.test.ts` → that test FAILS (the EU
URL is not refused as production).

### Step 2: Name both deployments

In `convex/model/seed.ts` replace

```ts
const PROD_DEPLOYMENT = "strong-stoat-772";
```

with

```ts
// Production, by name: the EU deployment, and the US one it replaced on
// 2026-10-12 (kept until that deployment is deleted).
const PROD_DEPLOYMENTS = ["knowing-akita-405", "strong-stoat-772"];
```

and replace the `if` in `assertDevDeployment` with

```ts
if (PROD_DEPLOYMENTS.some((name) => site.includes(name) || cloud.includes(name))) {
  throw new Error("seed:japan does not run on the production deployment.");
}
```

**Verify**: `pnpm test convex/tests/seed.test.ts` → all pass. `grep -c "PROD_DEPLOYMENT\b" convex/model/seed.ts` → `0`.

### Step 3: Update the two docs

- `docs/byo-backend.md` line 7: replace `` `strong-stoat-772` `` with
  `` the EU Convex deployment `knowing-akita-405` ``.
- `tasks.md` item 1: delete the trailing sentence
  ``Still naming the old deployment: the seed guard (`convex/model/seed.ts`) and `docs/byo-backend.md`.``

**Verify**: `grep -c "strong-stoat-772" docs/byo-backend.md` → `0`; `grep -c "Still naming the old deployment" tasks.md` → `0`

### Step 4: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- Extended test: the EU production site URL and cloud URL are both refused
  with the "production" error even when `CONVEX_DEPLOYMENT` says `dev:test`.
- The existing assertions for the old name stay and still pass.

## Done criteria

- [ ] `pnpm test convex/tests/seed.test.ts` passes
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "knowing-akita-405" convex/model/seed.ts` → `1`
- [ ] `git status --short` shows only the four in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `seed.ts` no longer has the `PROD_DEPLOYMENT` constant or the excerpted `if`.
- `tasks.md` names a different production deployment than `knowing-akita-405`
  (the name in this plan would then be stale; report what it says).

## Maintenance notes

- When the old US deployment is deleted in the Convex dashboard, remove
  `"strong-stoat-772"` from the list and from the test.
- If production ever moves again, this list is the place to add the new name;
  the test in `seed.test.ts` shows the shape.
