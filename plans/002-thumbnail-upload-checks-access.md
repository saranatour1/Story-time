# Plan 002: Thumbnail uploads check experience access

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/media.ts convex/tests/thumb.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

A photo has a small list thumbnail stored beside it. The two Convex mutations
that reserve and attach a thumbnail only check that the caller uploaded the
photo. They do not check that the caller still has access to the experience.
So a person whose access was revoked, or who was demoted to viewer, can still
replace the thumbnail of any photo they once uploaded, and everyone on the
trip (and every share-link reader) sees the new picture. It also works on an
archived experience, which is meant to be read-only. The mutation that
confirms a full upload already does the right check; this plan makes the
thumbnail mutations do the same.

## Current state

- `convex/model/media.ts` — uploads. The correct pattern, in `confirmUpload`
  (around line 166):

  ```ts
  if (media.eventId === undefined) throw new Error("Upload not found");
  // Access can be revoked between reserve and confirm.
  const { event } = await requireEventAccess(ctx, media.eventId, "contributor");
  assertNotArchived(event);
  ```

- `reserveThumb` (around line 193) today:

  ```ts
  const reserveThumb = mutation({
    args: { mediaId: v.id("media"), size: v.number() },
    handler: async (ctx, args) => {
      const userId = await requireUserId(ctx);
      const media = await ctx.db.get("media", args.mediaId);
      if (media === null || media.uploaderId !== userId || media.status === "deleted") {
        throw new Error("Upload not found");
      }
      if (!Number.isInteger(args.size) || args.size < 1 || args.size > MAX_THUMB_BYTES) {
  ```

- `attachThumb` (around line 219) today starts the same way:

  ```ts
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const media = await ctx.db.get("media", args.mediaId);
    if (media === null || media.uploaderId !== userId || media.status === "deleted") {
      throw new Error("Upload not found");
    }
    if (!args.thumbR2Key.startsWith(`thumbs/${args.mediaId}/`)) throw new Error("Upload not found");
  ```

- `requireEventAccess` and `assertNotArchived` come from `convex/lib/access.ts`
  and are already imported in `media.ts`. `requireEventAccess(ctx, eventId, "contributor")`
  throws `Error("Event not found")` when the caller has no active grant or
  only a viewer grant. The owner passes. `assertNotArchived(event)` throws a
  `ConvexError` when `event.status === "archived"`.
- A profile image is a `media` row with `purpose === "avatar"` and no
  `eventId`. It must keep working without an experience check.
- Roles other than owner live in the `sessions` table: a row
  `{ eventId, userId, grantedBy, role }`, and `revokedAt` set when revoked.
- Tests: `convex/tests/thumb.test.ts`. Its `setup()` creates an owner, an
  `other` user with no access, an experience, and one confirmed photo
  uploaded by the owner.
- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose     | Command                                | Expected on success |
| ----------- | -------------------------------------- | ------------------- |
| Thumb tests | `pnpm test convex/tests/thumb.test.ts` | all pass            |
| Typecheck   | `pnpm typecheck`                       | exit 0              |
| Lint        | `pnpm lint`                            | exit 0              |
| All tests   | `pnpm test`                            | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/media.ts` (`reserveThumb` and `attachThumb` only)
- `convex/tests/thumb.test.ts`

**Out of scope** (do NOT touch):

- `src/routes/api/upload.ts` — the Worker route already turns a Convex error
  into an HTTP error; it needs no change.
- `confirmUpload`, `reserveUpload`, `deletableBy` and every other function in `media.ts`.
- The error messages. Keep `"Upload not found"`.

## Git workflow

- Branch: `fix/thumb-access-check`, cut from `master`.
- One commit, plain-sentence message, for example:
  `Check experience access before a thumbnail is stored`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

In `convex/tests/thumb.test.ts`, add `import type { Id } from "../_generated/dataModel";`
if it is not there, and add this test inside `describe("thumbnails", ...)`:

```ts
test("a revoked or demoted uploader, or an archived trip, takes no new thumb", async () => {
  const { t, owner, eventId } = await setup();
  const friendId = await t.run((ctx) => ctx.db.insert("users", {}));
  const friend = t.withIdentity({ subject: friendId });
  const ownerId = await t.run(async (ctx) => (await ctx.db.get("events", eventId))!.ownerId);
  const sessionId = await t.run((ctx) =>
    ctx.db.insert("sessions", {
      eventId,
      userId: friendId,
      grantedBy: ownerId,
      role: "contributor",
    }),
  );
  const { mediaId } = await friend.mutation(api.api.media.reserveUpload, {
    eventId,
    size: 1000,
    mime: "image/jpeg",
  });
  await friend.mutation(api.api.media.confirmUpload, { mediaId });
  // While they contribute, it works.
  const ok = await friend.mutation(api.api.media.reserveThumb, { mediaId, size: 500 });
  const attach = (who: typeof friend, id: Id<"media">, key: string) =>
    who.mutation(api.api.media.attachThumb, {
      mediaId: id,
      thumbR2Key: key,
      thumbSize: 500,
      width: 100,
      height: 100,
    });
  await attach(friend, mediaId, ok.r2Key);

  // Demoted to viewer.
  await t.run((ctx) => ctx.db.patch("sessions", sessionId, { role: "viewer" }));
  await expect(friend.mutation(api.api.media.reserveThumb, { mediaId, size: 500 })).rejects.toThrow(
    /not found/i,
  );
  await expect(attach(friend, mediaId, `thumbs/${mediaId}/x`)).rejects.toThrow(/not found/i);

  // Revoked.
  await t.run((ctx) =>
    ctx.db.patch("sessions", sessionId, { role: "contributor", revokedAt: Date.now() }),
  );
  await expect(friend.mutation(api.api.media.reserveThumb, { mediaId, size: 500 })).rejects.toThrow(
    /not found/i,
  );
  await expect(attach(friend, mediaId, `thumbs/${mediaId}/x`)).rejects.toThrow(/not found/i);

  // Archived: read-only, even for the owner's own photo.
  const mine = await owner.mutation(api.api.media.reserveUpload, {
    eventId,
    size: 1000,
    mime: "image/jpeg",
  });
  await owner.mutation(api.api.media.confirmUpload, { mediaId: mine.mediaId });
  await t.run((ctx) => ctx.db.patch("events", eventId, { status: "archived" }));
  await expect(
    owner.mutation(api.api.media.reserveThumb, { mediaId: mine.mediaId, size: 500 }),
  ).rejects.toThrow(/archived/i);
});
```

If the `sessions` insert fails validation, open `convex/schema.ts`, find
`sessions: defineTable(`, and add only the fields it requires.

**Verify**: `pnpm test convex/tests/thumb.test.ts` → the new test FAILS (the
demoted `reserveThumb` call resolves instead of rejecting). The other three pass.

### Step 2: Add the access check to both mutations

In `convex/model/media.ts`, in `reserveThumb` AND in `attachThumb`, directly
after the first `if (...) { throw new Error("Upload not found"); }` block
(the one that checks `media.uploaderId !== userId`), insert:

```ts
// A thumb is part of the experience: whoever stores one must still
// contribute to it, and an archived experience takes nothing new.
if (media.purpose !== "avatar") {
  if (media.eventId === undefined) throw new Error("Upload not found");
  const { event } = await requireEventAccess(ctx, media.eventId, "contributor");
  assertNotArchived(event);
}
```

Do not change anything else in either handler.

**Verify**: `pnpm test convex/tests/thumb.test.ts` → all 4 tests pass.

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- The new test in Step 1 covers: contributor works, demoted viewer refused,
  revoked refused, archived refused.
- The three existing tests in `thumb.test.ts` cover the owner path and must
  still pass unchanged.

## Done criteria

- [ ] `pnpm test convex/tests/thumb.test.ts` passes with 4 tests
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "requireEventAccess(ctx, media.eventId, \"contributor\")" convex/model/media.ts` → `3`
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `reserveThumb` or `attachThumb` no longer match the excerpts above.
- An existing test outside `thumb.test.ts` starts failing after Step 2. That
  would mean something stores thumbs for media without an experience other
  than avatars; report which test.
- The avatar tests (`convex/tests/profile.test.ts`) fail.

## Maintenance notes

- Any new mutation that writes to a `media` row must check the experience,
  not only `uploaderId`. `confirmUpload` is the pattern.
- A reviewer should confirm the avatar branch still skips the experience check.
- Not in this plan: reading a thumb is already access-checked in
  `getForDownload` and in the share path.
