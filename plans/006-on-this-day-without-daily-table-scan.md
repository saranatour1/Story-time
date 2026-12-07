# Plan 006: The daily memory email stops rescanning every moment, and reaches everyone

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/onThisDay.ts convex/crons.ts convex/tests/email.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

Once a day a cron sends "A memory is waiting" to owners who opted in and have
a moment on today's date in a past year. Two problems. First, the cron's
entry point walks the entire `moments` table every day to fill in a
`monthDay` field on old rows, although new and edited moments have set that
field themselves for a long time; this is a one-off backfill running
forever, and its cost grows with every moment anyone adds. Second, the send
step reads only the first 500 moments with today's month-day across all
accounts, so once a date has more than 500, some owners silently get no
email. This plan points the cron straight at the send step and makes the
send step page through every matching moment.

## Current state

- `convex/crons.ts`:

  ```ts
  // A memory from a past year, if the owner asked to hear about it.
  // Minute 17, like the invite sweep, so it isn't on the hour.
  crons.cron("on this day", "17 15 * * *", internal.model.onThisDay.prepare, {});
  ```

- `convex/model/onThisDay.ts`, top:

  ```ts
  const BATCH = 100;
  const SCAN = 500;

  // Fills month-day on moments saved before the field existed, then sends.
  // Skipped entirely when email is not configured, so nothing is queued to fail.
  export const prepare = internalMutation({
    args: { cursor: v.optional(v.string()) },
    returns: v.null(),
    handler: async (ctx, args) => {
      if (!emailConfigured()) return null;
      const page = await ctx.db
        .query("moments")
        .paginate({ numItems: BATCH, cursor: args.cursor ?? null });
      for (const moment of page.page) {
        const monthDay = monthDayOf(moment.startsAt, moment.tzOffsetMinutes);
        if (moment.monthDay !== monthDay) {
          await ctx.db.patch("moments", moment._id, { monthDay });
        }
      }
      if (!page.isDone) {
        await ctx.scheduler.runAfter(0, internal.model.onThisDay.prepare, {
          cursor: page.continueCursor,
        });
      } else {
        await ctx.scheduler.runAfter(0, internal.model.onThisDay.send, {});
      }
      return null;
    },
  });
  ```

- `send`, in the same file:

  ```ts
  export const send = internalMutation({
    args: {},
    returns: v.null(),
    handler: async (ctx) => {
      if (!emailConfigured()) return null;
      const now = Date.now();
      const monthDay = monthDayOf(now, 0);
      const year = new Date(now).getUTCFullYear();
      const moments = await ctx.db
        .query("moments")
        .withIndex("by_monthDay", (q) => q.eq("monthDay", monthDay))
        .take(SCAN);
      const owners = new Set<Id<"users">>();
      for (const moment of moments) {
        if (localYear(moment.startsAt, moment.tzOffsetMinutes) >= year) continue;
        const event = await ctx.db.get("events", moment.eventId);
        if (event !== null) owners.add(event.ownerId);
      }
      const day = utcDay(now);
      const home = `${appOrigin()}/home`;
      for (const userId of owners) {
        // ... skips users without opt-in / confirmed email, skips if a
        // memoryMails row for (userId, day) exists, else inserts one and sends ...
      }
      return null;
    },
  });
  ```

  The `memoryMails` check makes sending idempotent per owner per UTC day, so
  processing the matches in several pages cannot send twice.

- `monthDay` is kept current by the moment writes: `convex/model/moments.ts`
  sets it on insert and whenever the start time or offset changes.
- Tests: `convex/tests/email.test.ts`, `describe("on this day", ...)`. They
  call `internal.model.onThisDay.prepare` and `internal.model.onThisDay.send`
  with `{}`, and use `enableMail()`, `disableMail()`, `mailsOf(fetchMock)` and
  `setup()` (returns `{ t, a, aId, eventId }`) defined earlier in that file.
  These tests must keep passing unchanged.
- The self-scheduling pagination pattern used in this repo
  (`convex/model/migrations.ts`):

  ```ts
  const page = await ctx.db
    .query("events")
    .paginate({ numItems: BATCH, cursor: args.cursor ?? null });
  // ...work on page.page...
  if (!page.isDone) {
    await ctx.scheduler.runAfter(0, internal.model.migrations.encryptPlainText, {
      cursor: page.continueCursor,
    });
  }
  ```

- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose     | Command                                | Expected on success |
| ----------- | -------------------------------------- | ------------------- |
| Email tests | `pnpm test convex/tests/email.test.ts` | all pass            |
| Typecheck   | `pnpm typecheck`                       | exit 0              |
| Lint        | `pnpm lint`                            | exit 0              |
| All tests   | `pnpm test`                            | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/onThisDay.ts`
- `convex/crons.ts` (the one `on this day` line)
- `convex/tests/email.test.ts` (add one test)

**Out of scope** (do NOT touch):

- `convex/schema.ts` — the `by_monthDay` index stays as it is.
- `convex/model/moments.ts`.
- Do not delete `prepare`: it stays as the manual backfill, and existing
  tests call it.
- The email text and the opt-in rules.

## Git workflow

- Branch: `perf/on-this-day-send`, cut from `master`.
- One commit, plain-sentence message, for example:
  `On this day: send without rescanning every moment, and past 500`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

Add inside `describe("on this day", ...)` in `convex/tests/email.test.ts`:

```ts
test("reaches an owner whose moment comes after the first hundred on that day", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 9, 12, 15));
  const { t, a, eventId } = await setup();
  await a.mutation(api.api.moments.create, {
    eventId,
    startsAt: Date.UTC(2025, 9, 12, 15),
    blocks: [{ type: "note", text: "first" }],
  });
  // Many more moments on the same date, all a's and all earlier in the index.
  await t.run(async (ctx) => {
    const row = await ctx.db.query("moments").first();
    if (row === null) throw new Error("missing moment");
    const { _id, _creationTime, ...rest } = row;
    void _id;
    void _creationTime;
    for (let i = 0; i < 600; i++) await ctx.db.insert("moments", rest);
  });
  // Someone else's memory, last in the index, who asked for the email.
  const bId = await t.run((ctx) =>
    ctx.db.insert("users", { email: "late@example.com", emailVerified: true, onThisDay: true }),
  );
  const b = t.withIdentity({ subject: bId });
  const theirs = await b.mutation(api.api.events.createDraft, {});
  await b.mutation(api.api.moments.create, {
    eventId: theirs,
    startsAt: Date.UTC(2025, 9, 12, 15),
    blocks: [{ type: "note", text: "late" }],
  });
  await t.finishAllScheduledFunctions(() => undefined);

  const fetchMock = enableMail();
  try {
    await t.mutation(internal.model.onThisDay.send, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const memory = mailsOf(fetchMock).filter((m) => m.subject === "A memory is waiting");
    expect(memory.map((m) => m.to)).toContain("late@example.com");
  } finally {
    disableMail();
  }
});
```

**Verify**: `pnpm test convex/tests/email.test.ts` → the new test FAILS
(`late@example.com` is not mailed: it is the 602nd match and only 500 are read).

### Step 2: Page through the matches in `send`

In `convex/model/onThisDay.ts`:

1. Delete `const SCAN = 500;`.
2. Change `send` to take an optional cursor and read one page:

   ```ts
   // One note per owner per UTC day, and only when a past year has this date.
   // The message names nothing about the memory. The day's moments are read a
   // page at a time, so a busy date still reaches everyone; an owner already
   // mailed today is skipped, so pages can't send twice.
   export const send = internalMutation({
     args: { cursor: v.optional(v.string()) },
     returns: v.null(),
     handler: async (ctx, args) => {
       if (!emailConfigured()) return null;
       const now = Date.now();
       const monthDay = monthDayOf(now, 0);
       const year = new Date(now).getUTCFullYear();
       const page = await ctx.db
         .query("moments")
         .withIndex("by_monthDay", (q) => q.eq("monthDay", monthDay))
         .paginate({ numItems: BATCH, cursor: args.cursor ?? null });
       const owners = new Set<Id<"users">>();
       for (const moment of page.page) {
   ```

   Keep the rest of the handler body as it is (the owners loop and the
   mailing loop), and just before the final `return null;` add:

   ```ts
   if (!page.isDone) {
     await ctx.scheduler.runAfter(0, internal.model.onThisDay.send, {
       cursor: page.continueCursor,
     });
   }
   ```

3. Change the comment above `prepare` to:

   ```ts
   // One-off: fills month-day on moments saved before the field existed, then
   // sends. New and edited moments set it themselves, so the daily cron calls
   // `send` directly. Run by hand on a deployment that has older moments:
   //   pnpm exec convex run model/onThisDay:prepare '{}'
   ```

   Leave `prepare`'s code unchanged (its `send` call with `{}` is still valid).

**Verify**: `pnpm test convex/tests/email.test.ts` → all pass, including the new test.

### Step 3: Point the cron at `send`

In `convex/crons.ts` change the last cron to:

```ts
crons.cron("on this day", "17 15 * * *", internal.model.onThisDay.send, {});
```

**Verify**: `grep -c "onThisDay.send" convex/crons.ts` → `1`; `grep -c "onThisDay.prepare" convex/crons.ts` → `0`

### Step 4: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- New test (Step 1): an owner whose moment is the 602nd match gets the email.
- The two existing "on this day" tests cover once-per-day, no secrets in the
  mail, and the opt-in rules; they must pass unchanged.

## Done criteria

- [ ] `pnpm test convex/tests/email.test.ts` passes, including the new test
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "SCAN" convex/model/onThisDay.ts` → `0`
- [ ] `convex/crons.ts` calls `internal.model.onThisDay.send`
- [ ] `git status --short` shows only the three in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `send` or `prepare` no longer match the excerpts.
- The new test passes before Step 2.
- `convex/tests/layout.test.ts` fails (it checks the shape of `convex/`); report its message.
- An existing "on this day" test fails after your change.

## Maintenance notes

- **Operator step**: on any deployment where email was configured only
  recently, run `pnpm exec convex run model/onThisDay:prepare '{}'` once
  (add `--deployment production-eu` for production) so moments older than the
  `monthDay` field are included. On a deployment where the daily cron has
  already run with email on, every row is filled and nothing needs doing.
- `send` computes the date from the clock on each page. A chain that crossed
  UTC midnight would switch dates mid-run; the cron runs at 15:17 UTC and a
  chain takes seconds, so this is not handled.
- Follow-up not in this plan: a today's moment still costs a read before it
  is skipped. An index on month-day plus year would avoid it; not worth it yet.
