# Plan 013: The docs say what the code does

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- docs/architecture.md docs/next-features.md convex/model/changes.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (plans 001 and 011 also edit `docs/architecture.md`, in other passages; no conflict expected)
- **Category**: docs
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

`docs/architecture.md` is the map coding agents and contributors read first.
Five statements in it and in `docs/next-features.md` are now wrong: two
limits, how sign-in links accounts, what the link-preview guard checks, and
whether the "next eight" features exist. A wrong map is worse than none:
someone will plan work that already shipped, or trust a limit that is not
the real one. This plan corrects those statements. It changes no code
behaviour.

## Current state

Each item gives the doc text as it is now and the code fact that contradicts it.

1. **Journal page cap.** `docs/architecture.md`, `journalPages` row of the
   data-model table, ends:

   ```
   Capped in code at 400 (`MAX_JOURNAL_PAGES` in `convex/lib/journal.ts`). |
   ```

   Fact: `convex/lib/limits.ts` has `export const MAX_JOURNAL_PAGES = 150;`.

2. **Moment cap.** `docs/architecture.md`, "Moment creation" section:

   ```
   It checks the 300-moment cap (`MOMENT_LIMIT` in `convex/lib/limits.ts`), encrypts place, geo, notes, and labels,
   ```

   Fact: `convex/lib/limits.ts` has `export const MOMENT_LIMIT = 100;`.

3. **Sign-in and email.** `docs/architecture.md`, "Auth and who may touch a trip":

   ```
   `createGithubUser` and `createGoogleUser` in `convex/model/users.ts` insert an empty `users` row. The OAuth profile is not copied. A typed email in Settings is stored and is not a login.
   ```

   Fact, from `convex/model/users.ts` (`userFor`, with its own comment):

   ```ts
   // The person a new provider login belongs to. A login seen before never gets
   // here: Convex Auth finds it in its accounts table. A new one (say Google, for
   // someone who signed up with GitHub) whose verified email exactly one person
   // here has confirmed is that person; two or more is ambiguous, so it makes a
   // new user instead. Privacy by default: a new row starts empty apart
   // from the verified contact email; nothing else from the profile is copied.
   ```

   and `verifyEmail` in the same file sets `emailVerified: true` on an
   address typed in Settings once its confirmation link is opened. So: the
   provider's verified email IS copied; and a confirmed address (from a
   provider or from Settings) is what a new provider login is matched on.

4. **Link previews.** `docs/architecture.md`, journal link card paragraph:

   ```
   and refuses localhost and literal IPs (`isPublicWebUrl`). It does not check where a hostname resolves.
   ```

   Fact: `convex/lib/publicWeb.ts` and `convex/model/ai/publicFetch.ts`
   resolve the hostname, refuse private and local addresses, pin the request
   to the addresses just checked, and re-check every redirect.
   (`convex/README.md` describes `model/ai/publicFetch.ts` as "Node action
   that fetches a public page, pinned to the addresses just checked.")

5. **The next eight.** `docs/next-features.md` line 3:

   ```
   Written 2026-10-12 against `journal` at `618d3fb` (PR #35, stacked on the simplification in PR #34). Docs only. Nothing here is built.
   ```

   Fact, from `tasks.md` ("Now" item 5): "All eight are built" (PRs #39–#46).

6. **A code comment.** `convex/model/changes.ts`, above `UNREAD_SCAN`:

   ```ts
   // Per kind, not a shared window. A trip holds at most 400 pages and a few
   // hundred moments, so this covers a burst of creates of one kind.
   ```

   Fact: 150 pages and 100 moments (see items 1 and 2).

Writing style of these docs: short plain sentences, backticks around file
paths and identifiers, no bold for emphasis. Match it.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0              |
| Lint      | `pnpm lint`      | exit 0              |
| Tests     | `pnpm test`      | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `docs/architecture.md` (the four passages in items 1–4)
- `docs/next-features.md` (line 3 only)
- `convex/model/changes.ts` (the comment in item 6 only; no code)

**Out of scope** (do NOT touch):

- Any code behaviour. If a doc and the code disagree, the code is the fact.
- `docs/user-guide.md` (already says 150), `docs/byo-backend.md` (plan 012),
  the CI and environment sections of `docs/architecture.md` (plans 001 and 011).
- The body of `docs/next-features.md` below line 3: it is a dated design
  record and stays as written, including its mentions of "400 pages".
- The account-linking behaviour itself. Whether a Settings-confirmed address
  should link logins is a product decision for the owner, noted below.

## Git workflow

- Branch: `docs/match-the-code`, cut from `master`.
- One commit, plain-sentence message, for example:
  `Docs: the real caps, how logins are matched, and what is built`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Confirm the facts before writing them

**Verify** each, and STOP if any differs:

- `grep -n "MAX_JOURNAL_PAGES =" convex/lib/limits.ts` → `export const MAX_JOURNAL_PAGES = 150;`
- `grep -n "MOMENT_LIMIT =" convex/lib/limits.ts` → `export const MOMENT_LIMIT = 100;`
- `grep -n "emailVerified: true" convex/model/users.ts` → at least two lines (one in `userFor`, one in `verifyEmail`)
- `grep -n "All eight are built" tasks.md` → one line

### Step 2: Fix `docs/architecture.md`

1. Replace `Capped in code at 400 (\`MAX_JOURNAL_PAGES\` in \`convex/lib/journal.ts\`).`with`Capped in code at 150 (\`MAX_JOURNAL_PAGES\` in \`convex/lib/limits.ts\`).`
2. Replace `the 300-moment cap` with `the 100-moment cap`.
3. Replace the three sentences quoted in item 3 with:

   ```
   `createGithubUser` and `createGoogleUser` in `convex/model/users.ts` make the `users` row. It holds the provider's verified email as a contact address and nothing else from the profile. A provider login seen for the first time joins an existing person when exactly one person here has confirmed that same address, whether it came from a provider or was typed in Settings and confirmed by its link; otherwise it becomes a new person (`userFor`).
   ```

4. Replace `It does not check where a hostname resolves.` with:

   ```
   It also looks the hostname up, refuses private and local addresses, sends the request only to the addresses it just checked, and checks every redirect the same way (`convex/lib/publicWeb.ts`, `convex/model/ai/publicFetch.ts`).
   ```

**Verify**: `grep -c "Capped in code at 400\|300-moment cap\|is not a login\|does not check where a hostname resolves" docs/architecture.md` → `0`

### Step 3: Fix `docs/next-features.md` line 3

Replace `Docs only. Nothing here is built.` with:

```
All eight are built (PRs #39 to #46); `tasks.md` has what came after. This file is kept as the design record, so its numbers are those of the day it was written.
```

**Verify**: `grep -c "Nothing here is built" docs/next-features.md` → `0`

### Step 4: Fix the comment in `convex/model/changes.ts`

Change the comment to:

```ts
// Per kind, not a shared window. A trip holds at most 150 pages and 100
// moments (lib/limits.ts), so this covers a burst of creates of one kind.
```

Keep the following comment line(s) as they are.

**Verify**: `grep -c "400 pages" convex/model/changes.ts` → `0`

### Step 5: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

No tests: documentation and one comment. The greps in each step are the checks.

## Done criteria

- [ ] All Step 2–4 greps return `0`
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `git diff --stat` shows only the three in-scope files, and `convex/model/changes.ts` differs only in comment lines
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- Any Step 1 check differs (a limit changed again, or the linking code changed).
- A quoted doc passage is not found.
- You find another stale statement. Report it; do not widen this plan.

## Maintenance notes

- **For the owner to decide** (not something this plan changes): an address
  typed in Settings and confirmed by link is enough for a later GitHub or
  Google login with that same verified address to join the account. That is
  convenient for someone with two providers, and it means whoever controls
  that mailbox at a provider later (a recycled work address, a lapsed domain)
  would land in the account. Limiting the match to provider-verified
  addresses, or asking for confirmation when accounts join, would close that.
- Limits live in `convex/lib/limits.ts`. A doc that quotes a number should
  name that file so the next change is easy to follow.
