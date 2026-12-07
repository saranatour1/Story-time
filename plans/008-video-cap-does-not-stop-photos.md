# Plan 008: Hitting the video cap no longer stops the photos in the same batch

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- src/lib/add-moments.ts src/lib/add-moments.test.ts`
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

An experience holds up to 150 photos and 5 videos; the two caps are
separate. When someone adds a batch of files, the uploader stops the whole
batch as soon as any upload is refused with a "holds up to" message. So a
batch of 6 videos and 100 photos stops at the sixth video, and the remaining
photos are reported as "this experience is full" although there is room for
them. This plan makes a full cap stop only files of that kind.

## Current state

- `src/lib/add-moments.ts` — `uploadAll` uploads picked files three at a time:

  ```ts
  export const uploadAll = async (
    items: Array<{ id: string; file: File }>,
    eventId: string,
    token: () => string,
    onProgress: (done: number, total: number) => void,
    stopped: () => boolean = () => false,
  ): Promise<{ uploaded: Map<string, string>; failures: string[]; full: boolean }> => {
    // Item id → uploaded media id.
    const uploaded = new Map<string, string>();
    const failures: string[] = [];
    let done = 0;
    let next = 0;
    let full = false;
    let eventFull = false;

    onProgress(0, items.length);
    const worker = async () => {
      while (next < items.length && !stopped() && !full) {
        const item = items[next++]!;
        try {
          // Read at each upload: tokens are short-lived and a batch can run for minutes.
          uploaded.set(item.id, await uploadMedia(item.file, eventId, token()));
        } catch (e) {
          const message = e instanceof Error ? e.message : "Upload failed";
          failures.push(`${item.file.name}: ${message}`);
          // Every later upload would fail the same way: the person's bytes, or
          // the experience's photo or video cap.
          if (/holds up to/i.test(message)) eventFull = true;
          if (/upload limit/i.test(message) || eventFull) full = true;
        }
        done++;
        onProgress(done, items.length);
      }
    };
    await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, worker));
    if (full && done < items.length) {
      failures.push(
        `${plural(items.length - done, "more file")} weren't uploaded: ${eventFull ? "this experience is full" : "the upload limit has been reached"}`,
      );
    }
    return { uploaded, failures, full };
  };
  ```

- The server messages it matches (`convex/model/media.ts`, in `reserveUpload`):

  ```ts
  message: isVideo
    ? `An experience holds up to ${MAX_VIDEOS_PER_EVENT} videos. Delete one to add another.`
    : `An experience holds up to ${MAX_PHOTOS_PER_EVENT} photos. Delete one to add another.`,
  ```

  and, for the person's total bytes: "You've reached your upload limit across
  all experiences. ..." (matched by `/upload limit/i`; that one really does
  stop everything and must keep doing so).

- `isVideoFile(file)` is already imported in `add-moments.ts` from `./upload`
  and returns true for `video/mp4`, `video/webm`, `video/quicktime`.
- The only caller is `src/lib/add-photos.ts:89`, which uses `uploaded` and
  `failures` and ignores `full`.
- Tests: `src/lib/add-moments.test.ts`, `describe("uploadAll", ...)`. Two
  existing tests stub `fetch` and assert these exact last failure lines,
  which must keep passing:
  - `"2 more files weren't uploaded: the upload limit has been reached"`
  - `"2 more files weren't uploaded: this experience is full"` (five photos,
    every upload refused with "An experience holds up to 50 photos. ...").

## Commands you will need

| Purpose      | Command                                 | Expected on success |
| ------------ | --------------------------------------- | ------------------- |
| Upload tests | `pnpm test src/lib/add-moments.test.ts` | all pass            |
| Typecheck    | `pnpm typecheck`                        | exit 0              |
| Lint         | `pnpm lint`                             | exit 0              |
| All tests    | `pnpm test`                             | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `src/lib/add-moments.ts` (`uploadAll` only)
- `src/lib/add-moments.test.ts`

**Out of scope** (do NOT touch):

- `convex/model/media.ts` and its messages.
- `src/lib/upload.ts`, `src/lib/add-photos.ts`.
- The `uploadAll` signature and return shape.

## Git workflow

- Branch: `fix/video-cap-keeps-photos`, cut from `master`.
- One commit, plain-sentence message, for example:
  `A full video cap no longer stops the photos in the same batch`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

Add to `describe("uploadAll", ...)` in `src/lib/add-moments.test.ts`:

```ts
test("a full video cap stops the videos, not the photos picked with them", async () => {
  const error = "An experience holds up to 5 videos. Delete one to add another.";
  vi.stubGlobal("fetch", async (_url: string, init: { headers: Record<string, string> }) =>
    init.headers["Content-Type"]?.startsWith("video/")
      ? new Response(JSON.stringify({ error }), { status: 400 })
      : new Response(JSON.stringify({ mediaId: "m" }), { status: 201 }),
  );
  const file = (id: string, type: string) => ({ id, file: new File(["x"], id, { type }) });
  const items = [
    file("v1", "video/mp4"),
    file("v2", "video/mp4"),
    file("v3", "video/mp4"),
    file("v4", "video/mp4"),
    file("p1", "image/png"),
    file("p2", "image/png"),
    file("p3", "image/png"),
  ];

  const { uploaded, failures } = await uploadAll(
    items,
    "event-1",
    () => "token",
    () => {},
  );

  expect([...uploaded.keys()].sort()).toEqual(["p1", "p2", "p3"]);
  expect(failures.at(-1)).toBe(
    "1 more video wasn't uploaded: this experience holds all the videos it can",
  );
});
```

Photos here are PNG so the thumbnail step (which needs a canvas) is the only
other network call; if the test environment throws inside the thumbnail
step, note that `uploadMedia` treats the thumbnail as best effort and
swallows a failed thumbnail. If the photos still fail for a reason unrelated
to this plan, see STOP conditions.

**Verify**: `pnpm test src/lib/add-moments.test.ts` → the new test FAILS
(`uploaded` is empty or missing photos).

### Step 2: Track a full cap per kind

Rewrite the body of `uploadAll` from `let full = false;` down to the
`return`, to this shape:

```ts
// The person's bytes ran out: every later upload would fail the same way.
let full = false;
// A cap that is full for one kind leaves room for the other.
const capped = { photo: false, video: false };
const skipped = { photo: 0, video: 0 };

onProgress(0, items.length);
const worker = async () => {
  while (next < items.length && !stopped() && !full) {
    const item = items[next++]!;
    const kind = isVideoFile(item.file) ? "video" : "photo";
    if (capped[kind]) {
      skipped[kind]++;
    } else {
      try {
        // Read at each upload: tokens are short-lived and a batch can run for minutes.
        uploaded.set(item.id, await uploadMedia(item.file, eventId, token()));
      } catch (e) {
        const message = e instanceof Error ? e.message : "Upload failed";
        failures.push(`${item.file.name}: ${message}`);
        if (/holds up to/i.test(message)) capped[kind] = true;
        if (/upload limit/i.test(message)) full = true;
      }
    }
    done++;
    onProgress(done, items.length);
  }
};
await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, worker));
if (full && done < items.length) {
  failures.push(
    `${plural(items.length - done, "more file")} weren't uploaded: the upload limit has been reached`,
  );
}
const everythingCapped = capped.photo && capped.video;
const onlyKind =
  items.every((i) => isVideoFile(i.file)) || items.every((i) => !isVideoFile(i.file));
const left = skipped.photo + skipped.video;
if (left > 0 && (everythingCapped || onlyKind)) {
  failures.push(`${plural(left, "more file")} weren't uploaded: this experience is full`);
} else {
  for (const kind of ["photo", "video"] as const) {
    if (skipped[kind] > 0) {
      failures.push(
        `${skipped[kind]} more ${kind}${skipped[kind] === 1 ? " wasn't" : "s weren't"} uploaded: this experience holds all the ${kind}s it can`,
      );
    }
  }
}
return { uploaded, failures, full: full || capped.photo || capped.video };
```

Remove the now-unused `eventFull` variable. Update the comment above
`uploadAll` to say: "Stops early when `stopped` says so or the person's
upload room runs out. A photo or video cap that is full stops only files of
that kind."

**Verify**: `pnpm test src/lib/add-moments.test.ts` → all pass: the new test
and both existing `uploadAll` tests with their exact messages.

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- New test (Step 1): videos capped, photos in the same batch still upload,
  and the summary names videos.
- Existing tests: the upload-limit stop and the all-photos "experience is
  full" message, unchanged.

## Done criteria

- [ ] `pnpm test src/lib/add-moments.test.ts` passes, including the new test
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "eventFull" src/lib/add-moments.ts` → `0`
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `uploadAll` no longer matches the excerpt.
- In the new test, the photo uploads fail for a reason other than the cap
  (for example the thumbnail step throws instead of being swallowed). Report
  the error; do not change `src/lib/upload.ts`.
- An existing test's expected message cannot be kept without changing the test.

## Maintenance notes

- The match is on the server's message text ("holds up to", "upload limit").
  If those messages in `convex/model/media.ts` are reworded, this stops
  working silently; the tests here use the same strings as a reminder.
  A sturdier fix (the Worker route passing the error `code` through) was left
  out to keep this change in one file.
- Not in this plan: one file too big for the person's remaining bytes still
  stops smaller files that would have fitted.
