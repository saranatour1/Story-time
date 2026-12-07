# Plan 014: Upload size and type caps are declared once

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- src/routes/api/upload.ts src/lib/upload.ts convex/lib/limits.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. (Plan 007 also edits
> `src/routes/api/upload.ts`, lower in the file; if it has landed, only the
> constants at the top need to match the excerpt below.)

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none; do after plan 007 if both are being done
- **Category**: tech-debt
- **Planned at**: commit `9e995ea`, 2026-11-10

## Why this matters

The size caps for photos, videos, profile images and the journal PDF, and
the lists of allowed video and profile-image types, are each written out in
three places: the Convex limits file (the one the server enforces), the
Worker upload route, and the browser upload helper. The photo cap has
already changed twice. Each change has to be made three times, and a copy
that drifts makes the browser or the Worker refuse (or accept) something the
server would not. `convex/lib/limits.ts` says of itself "Every cap lives
here"; this plan makes that true for uploads.

## Current state

- `convex/lib/limits.ts` — the source of truth. The relevant exports:

  ```ts
  export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
  export const MAX_THUMB_BYTES = 400 * 1024;
  export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
  // A journal printed to a locked PDF, for its share link.
  export const MAX_PDF_BYTES = 50 * 1024 * 1024;
  export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
  export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
  export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  ```

  It is a plain module with no Convex imports, and both `src` files below
  already import `MAX_THUMB_BYTES` from it, so importing more is safe.

- `src/routes/api/upload.ts` (the Worker route), top of file:

  ```ts
  import { MAX_THUMB_BYTES } from "../../../convex/lib/limits";
  import { bearerToken, convexAs, json, ssecKeyFor } from "@/server/r2";

  const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
  const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
  const MAX_PDF_BYTES = 50 * 1024 * 1024;
  ```

  These four are used once, in the `cap` expression:

  ```ts
  const cap = isAvatar
    ? MAX_AVATAR_BYTES
    : isPdf
      ? MAX_PDF_BYTES
      : isVideo
        ? MAX_VIDEO_BYTES
        : MAX_PHOTO_BYTES;
  ```

- `src/lib/upload.ts` (the browser helper):

  ```ts
  import { MAX_THUMB_BYTES } from "../../convex/lib/limits";
  import { displayThumbnail, fitPhoto } from "./thumbs";
  import { stripExif } from "./strip-exif";

  export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
  export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
  export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
  export const MEDIA_ACCEPT = `image/*,${VIDEO_TYPES.join(",")}`;

  export const isVideoFile = (file: File) => VIDEO_TYPES.includes(file.type);
  ```

  and further down:

  ```ts
  export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
  export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  ```

- Who imports these names from `@/lib/upload` or `./upload`:
  - `src/components/avatar-field.tsx` imports `AVATAR_TYPES`.
  - `src/lib/add-moments.ts` imports `isVideoFile, MAX_VIDEO_BYTES, uploadMedia`.

  Those imports must keep working without editing those files, so
  `src/lib/upload.ts` keeps exporting the same names.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0              |
| Lint      | `pnpm lint`      | exit 0              |
| Tests     | `pnpm test`      | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `src/routes/api/upload.ts` (the imports and the four constants at the top, and the `cap` expression)
- `src/lib/upload.ts` (the five constant declarations)

**Out of scope** (do NOT touch):

- `convex/lib/limits.ts` — values stay exactly as they are.
- The error message strings ("Photos can be at most 20 MB" and so on) in any
  file: tests and the batch uploader match on them.
- `src/components/avatar-field.tsx`, `src/lib/add-moments.ts`.
- Anything below the constants in `src/routes/api/upload.ts` other than the
  `cap` expression.

## Git workflow

- Branch: `chore/upload-caps-one-place`, cut from `master`.
- One commit, plain-sentence message, for example:
  `Upload caps come from convex/lib/limits.ts everywhere`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: The Worker route

In `src/routes/api/upload.ts`:

1. Replace the `limits` import with:

   ```ts
   import {
     MAX_AVATAR_BYTES,
     MAX_PDF_BYTES,
     MAX_THUMB_BYTES,
     MAX_UPLOAD_BYTES,
     MAX_VIDEO_BYTES,
   } from "../../../convex/lib/limits";
   ```

2. Delete the four local `const MAX_..._BYTES = ...;` lines.
3. In the `cap` expression, change `MAX_PHOTO_BYTES` to `MAX_UPLOAD_BYTES`.

**Verify**: `pnpm typecheck` → exit 0. `grep -c "1024 \* 1024" src/routes/api/upload.ts` → `0`.

### Step 2: The browser helper

In `src/lib/upload.ts`:

1. Replace the `limits` import with:

   ```ts
   import {
     AVATAR_MIME_TYPES,
     MAX_AVATAR_BYTES,
     MAX_THUMB_BYTES,
     MAX_UPLOAD_BYTES,
     MAX_VIDEO_BYTES,
     VIDEO_MIME_TYPES,
   } from "../../convex/lib/limits";
   ```

2. Replace the three declarations at the top
   (`MAX_UPLOAD_BYTES`, `MAX_VIDEO_BYTES`, `VIDEO_TYPES`) with:

   ```ts
   // The caps are the server's (convex/lib/limits.ts), passed on under the
   // names the app already uses.
   export { MAX_AVATAR_BYTES, MAX_UPLOAD_BYTES, MAX_VIDEO_BYTES };
   export const VIDEO_TYPES = VIDEO_MIME_TYPES;
   ```

   Keep the `MEDIA_ACCEPT` and `isVideoFile` lines as they are.

3. Further down, delete `export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;`
   and change the next line to `export const AVATAR_TYPES = AVATAR_MIME_TYPES;`.

**Verify**: `pnpm typecheck` → exit 0. `grep -c "1024 \* 1024" src/lib/upload.ts` → `0`.

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

No new tests: the values are identical before and after, so existing tests
(`src/lib/add-moments.test.ts`, `convex/tests/app.test.ts`) cover behaviour.
Typecheck proves every name still resolves.

## Done criteria

- [ ] `grep -rn "1024 \* 1024" src/routes/api/upload.ts src/lib/upload.ts` → no matches
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `src/lib/upload.ts` still exports `MAX_UPLOAD_BYTES`, `MAX_VIDEO_BYTES`, `MAX_AVATAR_BYTES`, `VIDEO_TYPES`, `AVATAR_TYPES`, `MEDIA_ACCEPT`, `isVideoFile`
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- A value in `convex/lib/limits.ts` differs from the local copy it replaces
  (the copies have already drifted; report which, and which one the owner
  should keep).
- Lint rejects a re-export (`export { ... }`) in `src/lib/upload.ts`; then
  use `export const MAX_UPLOAD_BYTES = LIMITS_MAX_UPLOAD_BYTES`-style aliases
  via an `import { MAX_UPLOAD_BYTES as ... }` instead, keeping the exported names.
- The production build pulls Convex server code into the browser bundle
  because of this import (it should not: `limits.ts` has no imports).

## Maintenance notes

- The human-readable messages still say "20 MB", "50 MB", "2 MB" in three
  files. They were left alone because tests and `src/lib/add-moments.ts`
  match on their wording. If a cap changes, search for the old number in
  `src/` and `convex/model/media.ts`.
- A new upload kind should add its cap to `convex/lib/limits.ts` and import
  it, never redeclare it.
