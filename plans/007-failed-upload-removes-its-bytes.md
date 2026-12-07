# Plan 007: An upload that fails after its bytes are stored removes them

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- src/routes/api/upload.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (if plan 014 is also being done, do 007 first; both edit `src/routes/api/upload.ts`)
- **Category**: bug
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

Photos are stored in Cloudflare R2 by a Worker route. The route reserves a
row in Convex, writes the bytes to R2, then asks Convex to confirm. If the
confirm fails (access was revoked meanwhile, the trip was archived, the
network dropped), the route returns an error but leaves the bytes in R2.
Convex later marks the reserved row `deleted`, but Convex cannot reach R2,
so the object stays. For a trip photo it is cleaned only if the whole
experience is deleted; for a profile image, never. The same happens to a
thumbnail whose attach step fails. This plan deletes the object in the
route's error path.

## Current state

- `src/routes/api/upload.ts` — the only upload route. The main path (inside
  the `POST` handler, around lines 59–93):

  ```ts
  const convex = convexAs(token);
  try {
    // Convex enforces access, type and caps before any bytes move.
    const reserved = isAvatar
      ? await convex.mutation(api.media.reserveAvatarUpload, { size, mime })
      : isPdf
        ? await convex.mutation(api.pdf.reserve, { eventId: eventId as Id<"events">, size })
        : await convex.mutation(api.media.reserveUpload, {
            eventId: eventId as Id<"events">,
            size,
            mime,
          });
    // FixedLengthStream errors if the body isn't exactly `size` bytes,
    // so the declared (checked) size is the real size.
    await env.MEDIA.put(reserved.r2Key, request.body.pipeThrough(new FixedLengthStream(size)), {
      httpMetadata: { contentType: mime },
      ssecKey: await ssecKeyFor(reserved.keyScope, reserved.keyVersion),
    });
    await convex.mutation(api.media.confirmUpload, {
      mediaId: reserved.mediaId,
    });
    return json({ mediaId: reserved.mediaId }, 201);
  } catch (e) {
    if (e instanceof ConvexError) {
      const data = e.data as { message?: string } | string;
      return json({ error: typeof data === "string" ? data : data.message }, 400);
    }
    // Keep the real cause in the server log; the client gets a generic message.
    console.error("[upload] failed", e);
    return json({ error: "Upload failed" }, 500);
  }
  ```

- The thumbnail path, `storeThumb` in the same file (around lines 122–147):

  ```ts
  try {
    const reserved = await convex.mutation(api.media.reserveThumb, {
      mediaId: mediaId as Id<"media">,
      size,
    });
    await env.MEDIA.put(reserved.r2Key, request.body.pipeThrough(new FixedLengthStream(size)), {
      httpMetadata: { contentType: "image/jpeg" },
      ssecKey: await ssecKeyFor(reserved.keyScope, reserved.keyVersion),
    });
    const previous = await convex.mutation(api.media.attachThumb, {
      mediaId: mediaId as Id<"media">,
      thumbR2Key: reserved.r2Key,
      thumbSize: size,
      width,
      height,
    });
    if (previous) await env.MEDIA.delete(previous);
    return json({ mediaId }, 201);
  } catch (e) {
    if (e instanceof ConvexError) {
      const data = e.data as { message?: string } | string;
      return json({ error: typeof data === "string" ? data : data.message }, 400);
    }
    console.error("[upload] thumb failed", e);
    return json({ error: "Upload failed" }, 500);
  }
  ```

- `env.MEDIA` is the R2 bucket binding (`import { env } from "cloudflare:workers"`).
  `env.MEDIA.delete(key)` resolves even when the key does not exist, so it is
  safe to call when the `put` itself failed part-way.
- What happens to the Convex row needs no change: a row left `reserved` is
  marked `deleted` within about an hour by the `sweepReservedUploads` cron in
  `convex/model/media.ts`, and until then it only counts toward the person's
  upload allowance.
- This route has no tests, and the repo has no harness for Worker routes
  (they import `cloudflare:workers`). Do not build one in this plan.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0              |
| Lint      | `pnpm lint`      | exit 0              |
| Tests     | `pnpm test`      | exit 0              |

## Scope

**In scope** (the only file you should modify):

- `src/routes/api/upload.ts`

**Out of scope** (do NOT touch):

- `convex/` — no backend change.
- `src/routes/api/media.$id.ts`, `src/routes/api/events.$id.ts`.
- The response bodies and status codes: clients depend on them.
- The size caps at the top of the file (plan 014 handles those).

## Git workflow

- Branch: `fix/failed-upload-cleans-r2`, cut from `master`.
- One commit, plain-sentence message, for example:
  `A failed upload no longer leaves its bytes in storage`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Remember the key and delete it on failure (main path)

In the `POST` handler:

1. Directly above the `try {` add:

   ```ts
   // The object this request wrote. If a later step fails, nothing else
   // will ever remove it: Convex can't reach R2.
   let storedKey: string | undefined;
   ```

2. Directly before `await env.MEDIA.put(` add `storedKey = reserved.r2Key;`
   (before, not after: a `put` that fails half-way may still leave an object).
3. At the very start of the `catch (e) {` block add:

   ```ts
   if (storedKey !== undefined) {
     await env.MEDIA.delete(storedKey).catch((err: unknown) =>
       console.error("[upload] cleanup failed", err),
     );
   }
   ```

Leave the rest of the `catch` block unchanged.

**Verify**: `pnpm typecheck` → exit 0

### Step 2: The same for thumbnails

In `storeThumb`, make the same three edits: `let storedKey: string | undefined;`
above its `try {`, `storedKey = reserved.r2Key;` before its `env.MEDIA.put(`,
and the same cleanup at the start of its `catch`. In addition, right after
the `attachThumb` mutation call returns, add `storedKey = undefined;` so that
a failure of the later `env.MEDIA.delete(previous)` does not delete the thumb
that was just attached.

**Verify**: `grep -c "storedKey" src/routes/api/upload.ts` → `9`

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

No automated test (see "Current state": there is no Worker-route harness).
Manual check for the operator, if they want one: with the app running
locally, start a photo upload, and revoke that contributor's access from
another session before it finishes; the upload returns an error and
`pnpm exec wrangler r2 object get story-time-media/<key> --local` finds nothing.

## Done criteria

- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] Both `catch` blocks in `src/routes/api/upload.ts` delete `storedKey` when it is set
- [ ] In the main path, nothing sets `storedKey = undefined` (a failed confirm must clean up); in `storeThumb`, it is cleared right after `attachThumb`
- [ ] `git status --short` shows only `src/routes/api/upload.ts`
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- The two `try` blocks no longer match the excerpts.
- `confirmUpload` can succeed and the code after it can still throw (then the
  cleanup would delete a confirmed photo). At the time of writing the only
  statement after it is `return json(...)`.

## Maintenance notes

- Any new step added after `env.MEDIA.put` and before the success response
  is covered by this cleanup. Any new step added after the Convex confirm is
  not, and must clear `storedKey` first.
- Deliberately not in this plan (recorded in `plans/README.md`):
  - Calling the Convex mutation `events.remove` directly, without the Worker
    route, deletes the rows and leaves the R2 objects. Only a hand-written
    client does that; the app always goes through `/api/events/$id`.
  - `listKeysForEvent` stops at 12,000 keys. With the caps at 150 photos and
    5 videos per experience, that needs thousands of deleted rows.
  - A profile image that uploads but whose `setAvatar` call then fails stays
    as a `ready` row with no way for the person to delete it.
