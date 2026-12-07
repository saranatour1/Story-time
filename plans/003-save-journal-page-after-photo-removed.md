# Plan 003: A journal page whose photo was removed can still be saved

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/journal.ts convex/tests/journal.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

A journal page can show a photo from a moment. When that photo is taken off
the moment (or the moment is deleted), the app deletes the photo's bytes and
marks its `media` row `deleted`. The page keeps its photo element, and the
editor already draws it as a grey print that says "This photo was removed".
That part is intended. The bug: every later save of that page fails with
"That photo isn't in this experience", because the save re-checks every
picture on the page. The owner cannot move, type or undo anything on the
cover, on an edited page, or on the page of a deleted moment until they find
and delete the dead print by hand. This plan lets a picture that is already
on the stored page stay through a save, while a newly added picture is still
checked.

## Current state

- `convex/model/journal.ts` — the journal. `encodeElements` (starts around
  line 149) validates and encrypts a page's elements:

  ```ts
  // Checks what a page holds and encrypts its words. With `drop`, anything that
  // doesn't belong (a photo from another experience, an unknown style) is left
  // out instead of refused: that is how an imported journal comes in.
  const encodeElements = async (
    ctx: QueryCtx,
    event: Doc<"events">,
    elements: ElementIn[],
    drop = false,
  ): Promise<Doc<"journalPages">["elements"]> => {
  ```

  and inside it, the picture check (around line 196):

  ```ts
  if (e.mediaId !== undefined) {
    const m = await mediaOf(e.mediaId);
    const ok =
      m !== null &&
      m.eventId === event._id &&
      m.status === "ready" &&
      m.mime.startsWith("image/") &&
      (e.kind === "sticker"
        ? m.purpose === "sticker"
        : m.momentId !== undefined || m.purpose === "sticker");
    if (!ok) return "That photo isn't in this experience.";
  }
  ```

- `savePage` (around line 688) calls it:

  ```ts
  const { page, event } = await editablePage(ctx, args.pageId);
  if (args.paper !== undefined && !PAPER_SET.has(args.paper))
    invalid("paper", "That paper doesn't exist.");
  await lockedStay(event, page.elements, args.elements);
  await ctx.db.patch("journalPages", page._id, {
    paper: args.paper ?? page.paper,
    elements: await encodeElements(ctx, event, await markRetyped(event, page, args.elements)),
    edited: true,
  });
  ```

  `page` is the stored `journalPages` row; `page.elements` is what is on the
  page now. Each element has `id`, `kind` and, for a photo or sticker, `mediaId`.

- `encodeElements` has five other callers in the same file (cover creation,
  page cutting, refresh, `addPage`, import). They must keep today's behaviour.
- Design decision already made in `docs/next-features.md` (feature 4): a
  removed photo is NOT kept or republished; "A grey print with 'This photo
  was removed' is the honest picture." Do not change what happens to the
  media row or its bytes.
- Tests: `convex/tests/journal.test.ts`. Its `setup()` returns
  `{ t, owner, viewer, other, eventId, photo, moment }`. `photo()` uploads and
  confirms a photo; `moment(startsAt, text, mediaId?)` creates a moment with
  that photo. The file uses fake timers; pages are cut by
  `await owner.mutation(api.api.journal.fill, { eventId })`. `JUNE_1` is a
  ready-made timestamp. The existing test "a page holds only what belongs:
  known styles, this experience's photos" (around line 669) shows the
  rejection being asserted with `.rejects.toThrow(/isn't in this experience/)`.
- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose       | Command                                  | Expected on success |
| ------------- | ---------------------------------------- | ------------------- |
| Journal tests | `pnpm test convex/tests/journal.test.ts` | all pass            |
| Typecheck     | `pnpm typecheck`                         | exit 0              |
| Lint          | `pnpm lint`                              | exit 0              |
| All tests     | `pnpm test`                              | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/journal.ts` (`encodeElements` signature and picture check, and the `savePage` call)
- `convex/tests/journal.test.ts`

**Out of scope** (do NOT touch):

- `convex/model/media.ts` — do not make photos undeletable while on a page.
  That was considered and rejected: it contradicts the design decision above.
- The other five `encodeElements` call sites.
- `src/components/journal/*` — the grey print already exists.

## Git workflow

- Branch: `fix/save-page-with-removed-photo`, cut from `master`.
- One commit, plain-sentence message, for example:
  `Let a page with a removed photo be saved`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

Add to the `describe("editing pages", ...)` block in `convex/tests/journal.test.ts`:

```ts
test("a page keeps a removed photo's print and still saves; a new one is refused", async () => {
  const { t, owner, eventId, photo, moment } = await setup();
  const mediaId = await photo();
  const momentId = await moment(JUNE_1, "Tram 28", mediaId);
  await owner.mutation(api.api.journal.fill, { eventId });
  const book = await owner.query(api.api.journal.get, { eventId });
  const page = book.pages.find((p) => p.elements.some((e) => e.mediaId === mediaId));
  if (page === undefined) throw new Error("no page shows the photo");

  // The moment goes, and with it the photo.
  await owner.mutation(api.api.moments.remove, { momentId });
  await owner.mutation(api.api.media.markDeleted, { mediaId });

  // Same things on the page: the save goes through.
  const elements = page.elements as ElementArg[];
  await owner.mutation(api.api.journal.savePage, { pageId: page._id, elements });

  // The removed photo can't be put on the page again under a new id.
  const print = elements.find((e) => e.mediaId === mediaId)!;
  await expect(
    owner.mutation(api.api.journal.savePage, {
      pageId: page._id,
      elements: [...elements, { ...print, id: "again" }],
    }),
  ).rejects.toThrow(/isn't in this experience/);
  void t;
});
```

Notes for making it compile:

- `journal.get` returns `pages`, each with `_id` and `elements` (see how the
  existing test "the owner saves a page; a viewer reads it and can't change
  it" reads `seen.pages[0]`). If the returned elements carry fields the
  `savePage` validator rejects, build each element with only the keys of
  `ElementArg` (`id, kind, x, y, w, h, rotation, z, style, tone, color, text,
  mediaId, momentId` and any other key in `vElement` in `journal.ts`).
- If `moment()` does not return the moment id, read it with
  `(await owner.query(api.api.moments.list, { eventId }))[0]!._id`.

**Verify**: `pnpm test convex/tests/journal.test.ts` → the new test FAILS at
the first `savePage` with "That photo isn't in this experience." All other
tests pass.

### Step 2: Let pictures already on the page stay

In `convex/model/journal.ts`:

1. Add a fifth parameter to `encodeElements` and extend its comment:

   ```ts
   // ... `kept` names pictures already on the stored page (id, kind and
   // media together): they stay even when the photo has since been removed,
   // so the page can still be saved. A picture new to the page is checked.
   const encodeElements = async (
     ctx: QueryCtx,
     event: Doc<"events">,
     elements: ElementIn[],
     drop = false,
     kept: ReadonlySet<string> = new Set(),
   ): Promise<Doc<"journalPages">["elements"]> => {
   ```

2. Change the picture check's condition from
   `if (e.mediaId !== undefined) {` to:

   ```ts
       if (e.mediaId !== undefined && !kept.has(`${e.id}:${e.kind}:${e.mediaId}`)) {
   ```

   Leave the body of that `if` unchanged.

3. In `savePage`, build the set from the stored page and pass it:

   ```ts
   const kept = new Set(
     page.elements.flatMap((e) =>
       e.mediaId === undefined ? [] : [`${e.id}:${e.kind}:${e.mediaId}`],
     ),
   );
   await ctx.db.patch("journalPages", page._id, {
     paper: args.paper ?? page.paper,
     elements: await encodeElements(
       ctx,
       event,
       await markRetyped(event, page, args.elements),
       false,
       kept,
     ),
     edited: true,
   });
   ```

Do not pass `kept` at any other call site.

**Verify**: `pnpm test convex/tests/journal.test.ts` → all pass, including the new test.

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- New test (Step 1): the regression (save succeeds with a removed photo) and
  the guard (the same removed photo under a new element id is refused).
- Existing "a page holds only what belongs" must still pass: an unattached
  upload and another experience's photo are still refused on a page that
  never held them.

## Done criteria

- [ ] `pnpm test convex/tests/journal.test.ts` passes, including the new test
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "kept" convex/model/journal.ts` → at least `4`
- [ ] `grep -n "encodeElements(" convex/model/journal.ts` shows `kept` passed only in `savePage`
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `encodeElements` or `savePage` no longer match the excerpts.
- The new test passes before Step 2 (the bug is already fixed some other way).
- `journal.get` does not return the photo element with its `mediaId` after
  `fill`, so the test cannot find the page.
- Making the test pass seems to need a change in `media.ts` or `moments.ts`.

## Maintenance notes

- The key includes `kind` on purpose: a stored `photo` element cannot be
  resaved as a `sticker` with the same media to dodge the sticker check.
- "Update this page" (`refresh`) rebuilds the layout with `drop = true`, so a
  removed photo leaves an untouched page on its own. This plan only matters
  for pages that are not rebuilt: the cover, edited pages, and pages of
  deleted moments.
- A reviewer should check that the share link still does not serve a deleted
  photo's bytes (it reads the `media` row's status; this plan does not touch that).
