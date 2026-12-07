# Plan 011: Anonymous sign-in is refused when APP_URL is not set

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/users.ts convex/tests/anonymous.test.ts docs/architecture.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW (changes local dev setup: see Maintenance notes)
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

Anonymous sign-in is a development convenience. It is meant to work only
when the deployment has the flag `ALLOW_ANONYMOUS_SIGNIN=true` AND every app
origin is local, so that a flag left on a real deployment does nothing. The
second check has a hole: when `APP_URL` is not set at all, the app origin
falls back to `http://localhost:3000`, which counts as local. So a
deployment with the flag on and `APP_URL` forgotten accepts anonymous
accounts from anyone on the internet (Convex dev deployments are reachable
publicly), each with its own AI and storage allowance. This plan makes the
guard require `APP_URL` to be set explicitly.

## Current state

- `convex/model/users.ts`, `createAnonymousUser` (around line 80):

  ```ts
  export const createAnonymousUser = internalMutation({
    args: {
      provider: v.object({
        name: v.literal("anonymous"),
        accountId: v.string(),
        profile: v.object({}),
      }),
    },
    returns: v.id("users"),
    handler: async (ctx) => {
      // The flag alone isn't enough: every app origin must be local too, so a
      // flag left on a production deployment does nothing.
      const localOnly = appOrigins().every((origin) => {
        const host = new URL(origin).hostname;
        return host === "localhost" || host === "127.0.0.1";
      });
      if (env.ALLOW_ANONYMOUS_SIGNIN !== "true" || !localOnly) {
        throw new ConvexError("Anonymous sign-in is disabled.");
      }
      return await ctx.db.insert("users", {});
    },
  });
  ```

- `convex/lib/appUrl.ts`: `appOrigins()` reads `env.APP_URL`; when it is
  unset, empty, or has no parsable entry, it returns `["http://localhost:3000"]`
  (and warns once). `env` is imported from `../_generated/server` in both
  files; `env.APP_URL` is `string | undefined`.
- `convex/tests/anonymous.test.ts` has two tests. The first one sets only
  the flag and expects sign-up to succeed:

  ```ts
  test("anonymous sign-up is rejected unless the deployment allows it", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    await expect(t.mutation(internal.model.users.createAnonymousUser, args)).rejects.toThrow(
      "Anonymous sign-in is disabled.",
    );

    // eslint-disable-next-line @convex-dev/no-process-env -- test setup
    process.env.ALLOW_ANONYMOUS_SIGNIN = "true";
    await expect(t.mutation(internal.model.users.createAnonymousUser, args)).resolves.toBeTruthy();
  });
  ```

  The second sets `APP_URL` to a public origin (expects rejection) and then
  to `"http://localhost:3000, http://127.0.0.1:5173"` (expects success). An
  `afterEach` deletes both variables.

- `docs/architecture.md`, environment table row:

  ```
  | `ALLOW_ANONYMOUS_SIGNIN`                             | no             | The string `true` allows the dev anonymous button. Leave unset in production.                                                   |
  ```

  and, under "Local development":

  ```
  Do not set `ALLOW_ANONYMOUS_SIGNIN` on a deployment that other people can reach.
  ```

- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose         | Command                                    | Expected on success |
| --------------- | ------------------------------------------ | ------------------- |
| Anonymous tests | `pnpm test convex/tests/anonymous.test.ts` | all pass            |
| Typecheck       | `pnpm typecheck`                           | exit 0              |
| Lint            | `pnpm lint`                                | exit 0              |
| All tests       | `pnpm test`                                | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/users.ts` (`createAnonymousUser` only)
- `convex/tests/anonymous.test.ts`
- `docs/architecture.md` (the two passages quoted above)

**Out of scope** (do NOT touch):

- `convex/lib/appUrl.ts` — the localhost fallback is used for invite links
  and OAuth redirects in local dev and stays.
- `convex/auth.ts` and the sign-in UI.

## Git workflow

- Branch: `fix/anonymous-needs-app-url`, cut from `master`.
- One commit, plain-sentence message, for example:
  `Anonymous sign-in needs APP_URL set, not just the flag`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Update the tests first

In `convex/tests/anonymous.test.ts`, change the end of the first test so the
flag alone is no longer enough:

```ts
// eslint-disable-next-line @convex-dev/no-process-env -- test setup
process.env.ALLOW_ANONYMOUS_SIGNIN = "true";
// The flag alone isn't enough: with no APP_URL the origin is only a
// fallback, and a deployment that forgot it may be a public one.
await expect(t.mutation(internal.model.users.createAnonymousUser, args)).rejects.toThrow(
  "Anonymous sign-in is disabled.",
);

// eslint-disable-next-line @convex-dev/no-process-env -- test setup
process.env.APP_URL = "http://localhost:3000";
await expect(t.mutation(internal.model.users.createAnonymousUser, args)).resolves.toBeTruthy();
```

Leave the second test unchanged.

**Verify**: `pnpm test convex/tests/anonymous.test.ts` → the first test FAILS
(the flag-only call resolves).

### Step 2: Require APP_URL in the guard

In `createAnonymousUser` replace the comment and the `if` with:

```ts
// The flag alone isn't enough: APP_URL must be set, and every origin in
// it local, so a flag left on a deployment that serves a real site (or
// one that forgot APP_URL, where the origin is only a fallback) does nothing.
const configured = (env.APP_URL?.trim() ?? "") !== "";
const localOnly = appOrigins().every((origin) => {
  const host = new URL(origin).hostname;
  return host === "localhost" || host === "127.0.0.1";
});
if (env.ALLOW_ANONYMOUS_SIGNIN !== "true" || !configured || !localOnly) {
  throw new ConvexError("Anonymous sign-in is disabled.");
}
```

**Verify**: `pnpm test convex/tests/anonymous.test.ts` → both tests pass.

### Step 3: Update the doc

In `docs/architecture.md`:

- Change the `ALLOW_ANONYMOUS_SIGNIN` table row's last cell to:
  `The string \`true\` allows the dev anonymous button, and only when \`APP_URL\` is set and every origin in it is localhost. Leave unset in production.`
  (keep the row's column alignment as the formatter leaves it).
- Replace the sentence
  `Do not set \`ALLOW_ANONYMOUS_SIGNIN\` on a deployment that other people can reach.`with`For the anonymous button in local dev, set both on the dev deployment: \`pnpm exec convex env set ALLOW_ANONYMOUS_SIGNIN true\` and \`pnpm exec convex env set APP_URL http://localhost:3000\`.`

**Verify**: `grep -c "convex env set APP_URL http://localhost:3000" docs/architecture.md` → `1`

### Step 4: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- Changed test: flag without `APP_URL` is refused; flag with a local
  `APP_URL` is allowed.
- Unchanged test: a public `APP_URL` is refused; several local origins are allowed.

## Done criteria

- [ ] `pnpm test convex/tests/anonymous.test.ts` passes
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "configured" convex/model/users.ts` → at least `2`
- [ ] `git status --short` shows only the three in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `createAnonymousUser` no longer matches the excerpt.
- Another test relies on anonymous sign-up with only the flag set (search
  `ALLOW_ANONYMOUS_SIGNIN` in `convex/tests/`); report it, do not weaken the guard.
- `env.APP_URL` is not readable from `convex/model/users.ts` (typecheck fails).

## Maintenance notes

- **Operator step**: local development that uses the anonymous button now
  needs `APP_URL` set on the dev deployment:
  `pnpm exec convex env set APP_URL http://localhost:3000`. Without it the
  button reports "Anonymous sign-in is disabled."
- A reviewer should confirm the guard still rejects a public `APP_URL` with
  the flag on.
