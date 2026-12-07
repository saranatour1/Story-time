# Plan 009: A guestbook note can be removed by its author or the owner

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/guestNotes.ts convex/api/guestNotes.ts src/components/event/guestbook.tsx convex/tests/activity.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

Anyone invited to an experience can leave a short note in its guestbook. The
guestbook holds 50 notes in total and there is no way to remove one: not for
the person who wrote it, not for the owner. One guest can fill it for
everyone, permanently, and a note from someone whose access was later
revoked stays forever. `tasks.md` already lists "hiding a note (owner)" as
open work. This plan adds a remove action for the note's author and the
experience's owner.

## Current state

- `convex/model/guestNotes.ts` — the whole feature. `leave` checks
  `requireEventAccess(ctx, args.eventId, "viewer")`, `assertNotArchived(event)`,
  the 500-character limit and the 50-note cap, inserts
  `{ eventId, authorId, text }` and logs it:

  ```ts
  await recordChange(ctx, {
    eventId: event._id,
    entity: "guestNote",
    entityId: noteId,
    actorId: userId,
    action: "create",
    fields: ["text"],
  });
  ```

  `list` returns, newest first:

  ```ts
  return {
    _id: row._id,
    authorName: author?.displayName,
    text: await decryptText(event._id, row.text),
    at: row._creationTime,
  };
  ```

  and the file ends with:

  ```ts
  // What the app calls. Registered once, by convex/api/guestNotes.ts, which re-exports it.
  export const guestNotesApi = { leave, list };
  ```

- `convex/api/guestNotes.ts` (the registration; the whole file):

  ```ts
  import { guestNotesApi } from "../model/guestNotes";

  // Written in convex/model/guestNotes.ts.
  export const { leave, list } = guestNotesApi;
  ```

- Repo rule (`convex/README.md`): public functions are written in
  `convex/model/<feature>.ts`, exported only inside the `…Api` object, and
  registered by the matching `export const { … }` line in `convex/api/`.
  `convex/tests/layout.test.ts` enforces this.
- `requireEventAccess(ctx, eventId, min)` (`convex/lib/access.ts`) returns
  `{ userId, event, role }` where `role` is `"owner" | "contributor" | "viewer"`,
  and throws `Error("Event not found")` for no access. A missing row and a
  forbidden row must give the same error so ids cannot be probed; this file's
  neighbours throw `new Error("Event not found")` or a `notFound()` helper for that.
- `recordChange` accepts `action: "create" | "update" | "delete"` (check
  `vChangeAction` in `convex/schema.ts`). Never put note text in a change row.
- `src/components/event/guestbook.tsx` renders each note as:

  ```tsx
  {
    notes?.map((note) => (
      <p key={note._id} className="text-sm">
        <span className="font-medium">{note.authorName ?? "Someone"}</span>
        <span className="text-muted-foreground"> · </span>
        {note.text}
      </p>
    ));
  }
  ```

  It already imports `useMutation` from `convex/react`, `api` from
  `@/lib/api`, `toast` from `sonner`, `errorMessage` from `@/lib/errors` and
  `Button` from `@/components/ui/button`. The component takes
  `{ eventId, archived }`.

- Tests: `convex/tests/activity.test.ts`. `setup()` returns
  `{ t, owner, viewer, stranger, eventId }` (viewer has a viewer grant,
  stranger has none). Notes are left with
  `viewer.mutation(api.api.guestNotes.leave, { eventId, text })`.
- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose        | Command                                   | Expected on success |
| -------------- | ----------------------------------------- | ------------------- |
| Activity tests | `pnpm test convex/tests/activity.test.ts` | all pass            |
| Layout test    | `pnpm test convex/tests/layout.test.ts`   | all pass            |
| Typecheck      | `pnpm typecheck`                          | exit 0              |
| Lint           | `pnpm lint`                               | exit 0              |
| All tests      | `pnpm test`                               | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/guestNotes.ts`
- `convex/api/guestNotes.ts`
- `src/components/event/guestbook.tsx`
- `convex/tests/activity.test.ts`
- `tasks.md` (one phrase, Step 5)

**Out of scope** (do NOT touch):

- `convex/schema.ts` — no schema change; a removed note is deleted, not hidden.
- `convex/_generated/*` — generated; types follow from the `api/` file.
- The 50-note cap and the 500-character limit.
- Share-link readers leaving notes (a separate open question in `tasks.md`).

## Git workflow

- Branch: `feat/remove-guestbook-note`, cut from `master`.
- One commit, plain-sentence message, for example:
  `A guestbook note can be removed by whoever wrote it, or the owner`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

Add to `convex/tests/activity.test.ts` (a new `describe("guestbook", ...)` block):

```ts
describe("guestbook", () => {
  test("its author or the owner removes a note; nobody else can", async () => {
    const { t, owner, viewer, stranger, eventId } = await setup();
    const otherId = await t.run((ctx) => ctx.db.insert("users", {}));
    const ownerId = await t.run(async (ctx) => (await ctx.db.get("events", eventId))!.ownerId);
    await t.run((ctx) =>
      ctx.db.insert("sessions", { eventId, userId: otherId, grantedBy: ownerId, role: "viewer" }),
    );
    const other = t.withIdentity({ subject: otherId });

    const first = await viewer.mutation(api.api.guestNotes.leave, { eventId, text: "One" });
    const second = await viewer.mutation(api.api.guestNotes.leave, { eventId, text: "Two" });

    // Who may remove each note is told to the app.
    const seenByOther = await other.query(api.api.guestNotes.list, { eventId });
    expect(seenByOther.every((n) => n.canRemove === false)).toBe(true);
    const seenByAuthor = await viewer.query(api.api.guestNotes.list, { eventId });
    expect(seenByAuthor.every((n) => n.canRemove === true)).toBe(true);

    await expect(other.mutation(api.api.guestNotes.remove, { noteId: first })).rejects.toThrow(
      /not found/i,
    );
    await expect(stranger.mutation(api.api.guestNotes.remove, { noteId: first })).rejects.toThrow(
      /not found/i,
    );

    await viewer.mutation(api.api.guestNotes.remove, { noteId: first });
    await owner.mutation(api.api.guestNotes.remove, { noteId: second });
    expect(await owner.query(api.api.guestNotes.list, { eventId })).toEqual([]);

    const changes = await t.run((ctx) => ctx.db.query("changes").collect());
    expect(changes.filter((c) => c.entity === "guestNote" && c.action === "delete")).toHaveLength(
      2,
    );
    expect(JSON.stringify(changes)).not.toContain("One");
  });
});
```

**Verify**: `pnpm typecheck` → FAILS (`remove` and `canRemove` do not exist yet). That is expected.

### Step 2: Add `remove` and `canRemove` on the backend

In `convex/model/guestNotes.ts`:

1. In `list`, take `userId` and `role` from the access check and add
   `canRemove` to each note:

   ```ts
   const { userId, event, role } = await requireEventAccess(ctx, args.eventId, "viewer");
   // ...
   return {
     _id: row._id,
     authorName: author?.displayName,
     text: await decryptText(event._id, row.text),
     at: row._creationTime,
     canRemove: role === "owner" || row.authorId === userId,
   };
   ```

2. Add after `list`:

   ```ts
   // Takes a note out of the book: whoever wrote it, while they can still see
   // the experience, or its owner. Anyone else gets the same answer as for a
   // note that isn't there.
   const remove = mutation({
     args: { noteId: v.id("guestNotes") },
     handler: async (ctx, args) => {
       const note = await ctx.db.get("guestNotes", args.noteId);
       if (note === null) throw new Error("Event not found");
       const { userId, event, role } = await requireEventAccess(ctx, note.eventId, "viewer");
       if (role !== "owner" && note.authorId !== userId) throw new Error("Event not found");
       assertNotArchived(event);
       await ctx.db.delete("guestNotes", note._id);
       await recordChange(ctx, {
         eventId: event._id,
         entity: "guestNote",
         entityId: note._id,
         actorId: userId,
         action: "delete",
         fields: [],
       });
       return null;
     },
   });
   ```

3. Change the last line to `export const guestNotesApi = { leave, list, remove };`.

In `convex/api/guestNotes.ts` change the export line to
`export const { leave, list, remove } = guestNotesApi;`.

**Verify**: `pnpm typecheck` → exit 0. `pnpm test convex/tests/activity.test.ts convex/tests/layout.test.ts` → all pass.

### Step 3: Add the button

In `src/components/event/guestbook.tsx`:

1. Add `const remove = useMutation(api.guestNotes.remove);` next to `leave`.
2. Replace the note rendering with:

   ```tsx
   {
     notes?.map((note) => (
       <p key={note._id} className="flex items-baseline gap-2 text-sm">
         <span className="min-w-0 flex-1">
           <span className="font-medium">{note.authorName ?? "Someone"}</span>
           <span className="text-muted-foreground"> · </span>
           {note.text}
         </span>
         {note.canRemove && !archived && (
           <Button
             type="button"
             variant="ghost"
             size="sm"
             data-track="guestbook_note_removed"
             aria-label={`Remove the note from ${note.authorName ?? "someone"}`}
             onClick={() =>
               void remove({ noteId: note._id })
                 .then(() => toast.success("Note removed"))
                 .catch((err: unknown) => toast.error(errorMessage(err)))
             }
           >
             Remove
           </Button>
         )}
       </p>
     ));
   }
   ```

**Verify**: `pnpm typecheck && pnpm lint` → exit 0. If `size="sm"` is not a
size the `Button` component accepts, open `src/components/ui/button.tsx` and
use the smallest text size it defines.

### Step 4: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

### Step 5: Note it in tasks.md

In `tasks.md`, in the "Next" list item 1 (Guestbook), change
`Still open: hiding a note (owner), and whether share-link readers may leave one.`
to
`A note can be removed by its author or the owner. Still open: whether share-link readers may leave one.`

**Verify**: `grep -c "hiding a note" tasks.md` → `0`

## Test plan

- New test (Step 1): author removes own note; owner removes anyone's; another
  viewer and a stranger are refused with "not found"; `list` reports
  `canRemove`; the change log records two deletes and never the note text.
- Existing guestbook assertions in `activity.test.ts` and
  `event-actions.test.ts` must still pass.

## Done criteria

- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "remove" convex/api/guestNotes.ts` → `1`
- [ ] The new test exists and passes
- [ ] `git status --short` shows only the five in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `convex/tests/layout.test.ts` fails after Step 2; report its message.
- `recordChange` rejects `action: "delete"` or `entity: "guestNote"`.
- The Activity screen (`src/components/event/activity-tab.tsx` or
  `src/lib/change-text.ts`) throws or shows nothing for a `guestNote` delete
  row. If a test in `src/lib/change-text.test.ts` fails, report it; adding a
  line of text for that row there is the only extra change you may make, and
  only if a test requires it.

## Maintenance notes

- Removing a note needs one tap and no confirmation, on purpose: the note is
  short and the author can write it again. If that proves too easy to do by
  accident, wrap it in the existing `ConfirmDialog`
  (`src/components/confirm-dialog.tsx`).
- The Activity badge counts guestbook `create` rows only, so a removal does
  not change the unread count.
- A person whose access was revoked cannot remove their own note; the owner can.
