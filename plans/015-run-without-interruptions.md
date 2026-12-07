# Story-time runs without interruptions

Written 2026-12-04 against `f76d4c4` (Convex Auth 2.1). Priority P1, effort L
in total, done as six small PRs in the order below. Each step stands alone.

## The goal

A signed-in person never hits a dead end, loses their place, loses words they
typed or loses photos they picked. That has to hold through the five things
that break a session today:

- a deploy
- a network blip
- a session that expires
- someone changing their access
- a big photo import

## What interrupts people today

Each item was checked in the code.

| #   | What happens                                                                                                                                                                                                             | Where                                                                                                     | Severity |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | -------- |
| 1   | A failed query replaces the whole page with "Something went wrong". Every query has `retry: false` and `throwOnError: true`, and access checks throw plain `Error`s, whose text Convex hides in production.              | `src/router.tsx:31-33`, `convex/lib/access.ts:28,60`                                                      | High     |
| 2   | "Try again" calls `reset()` and `router.invalidate()` but never resets the failed query, so the same error comes back. There are no per-route error screens, so one error takes the sidebar down too. Nothing is logged. | `src/router.tsx` `RouteError`                                                                             | High     |
| 3   | When a session ends mid-use (30 days idle, sign-out in another tab, a failed refresh), the tab goes to `/`. The deep link and any unsaved edit are lost.                                                                 | `src/routes/_app.tsx:19-22`, `convex/auth.ts:11-13`                                                       | High     |
| 4   | Each auth schema change empties the sessions table, which signs everyone out. That has happened twice in two months (2.0 beta, then 2.1).                                                                                | `tasks.md` "Auth 2.0 to production", `f76d4c4`                                                            | High     |
| 5   | Photo uploads get one `fetch` with no retry. Closing the tab mid-batch leaves orphans. Picking the same files again uploads them again, and the copies count toward the 150-photo cap.                                   | `src/lib/upload.ts:24-40`, `src/lib/add-photos.ts:64`                                                     | High     |
| 6   | After a deploy, an open tab that loads a `React.lazy` chunk which is gone crashes mid-story. Route chunks already reload themselves; these four imports don't, and there is no `vite:preloadError` handler.              | `e.$id.story.tsx:15-18`, `s.{-$name}.tsx:12-15`, `travel-scene.tsx:7`, `index.tsx:45`, `unwrapped.tsx:12` | Medium   |
| 7   | Nothing says when the connection drops. Saves hang without a word, AI and voice actions fail with "Connection lost", and Worker calls fail at once.                                                                      | no `connectionState` use anywhere                                                                         | Medium   |
| 8   | A photo that fails to load stays grey until it scrolls off screen and back.                                                                                                                                              | `src/lib/use-media-url.ts:47,64-68`                                                                       | Medium   |
| 9   | A fast import of 150 photos can hit the `writes` limit (300 a minute, about 2 per photo plus 1 per moment) partway through. The remaining files then fail one by one.                                                    | `convex/lib/rateLimit.ts:11`                                                                              | Medium   |
| 10  | An edit is lost on close, Back or picking another moment. There's no unsaved-changes guard, and unmounting the form deletes the photos uploaded into it.                                                                 | `moment-form.tsx:181-191`                                                                                 | Medium   |
| 11  | The experience page loads every moment up front and reloads them on each write.                                                                                                                                          | plan 004                                                                                                  | Medium   |
| 12  | `pnpm dev` runs `vp dev` inside `convex dev`, so a failed Convex push kills the web server. An orphaned `vp dev` can rewrite `node_modules/.vite/deps` with old packages.                                                | `package.json:10`                                                                                         | Low      |

**Already works, so leave it alone:**

- Convex re-sends queued mutations on reconnect and warns before unload while any are pending.
- Token refresh is shared across tabs and retried.
- `events.get` returns `null`, so the page shows "Experience not found".
- Caps are `ConvexError`s with readable messages.
- The upload sweep cron clears stale reservations.
- Databuddy `trackErrors` and Worker traces are on.

## The plan

### Step 1: No dead ends (S, fixes 1–3)

1. **Lost access is a state, not a crash.** In `convex/lib/access.ts`, make `denyAsNotFound` and `requireUserId` throw a `ConvexError`, with `{ code: "NOT_FOUND" }` and `{ code: "SIGNED_OUT" }`. Then `errorMessage` can show real text in production. `moments.list`, `sessions.members` and `media.unattached` get the same treatment.
2. **Errors that recover.** Set the QueryClient's `throwOnError` to `(e) => !isAccessError(e)`. Wrap the router in `QueryErrorResetBoundary`. Make "Try again" call `queryClient.resetQueries({ predicate: (q) => q.state.status === "error" })` before `router.invalidate()`.
3. **A per-route error screen for `_app`'s children.** Give them their own `errorComponent`, so the sidebar survives. On the experience routes, an access error shows "You no longer have access to this experience" and a link home.
4. **Report every error.** `RouteError` sends it to Databuddy (no URL params; the `/e/*` mask still applies).
5. **Signed out in place.** In `_app.tsx`, render `SignInScreen` where the page was, instead of `<Navigate to="/">`. That screen already says "You'll come straight back here", and the URL stays as it was. Show a toast once: "You were signed out. Sign in to carry on."

Done when: revoking someone's access while they look at a trip shows the access message; "Try again" recovers after a transient error; signing out in tab A leaves tab B on its URL with the sign-in card. Add tests in `convex/tests/` for the new error codes.

**Done 2026-12-07**, with three changes to the above:

- The signed-out code is `UNAUTHENTICATED`, which voice already used, not `SIGNED_OUT`. `requireEventAccess` checks sign-in first, so a signed-out caller gets it instead of `NOT_FOUND`.
- `throwOnError` stays `true`. Turning it off for access errors would leave those pages on their skeletons. The error screen reads the code instead (`errorKind` in `src/lib/errors.ts`). TanStack Router already puts each match's error component inside its parent, so the sidebar survives without a separate `errorComponent`.
- No `QueryErrorResetBoundary`. Resetting the failed queries before retrying is enough, because they come back as pending, not failed. The error screen also resets them when it goes, so coming back to a page retries it.

Tests: `convex/tests/access-errors.test.ts` and `src/lib/errors.test.ts`. A deliberate sign-out goes through `useSignOut` (`src/hooks/use-sign-out.ts`), so only that one leaves for `/`.

### Step 2: Deploys don't break open tabs (S, fixes 6)

1. **One helper for lazy imports.** Add `lazyWithReload(import)` in `src/lib/`. On a chunk error, it reloads the page once, guarded by a `sessionStorage` key so it can't loop. Use it for the five `React.lazy` imports above, and add `window.addEventListener("vite:preloadError", …)` in `src/start.ts` with the same guard.
2. **A version check.** Stamp the build id (git sha) into the client and into `/version.json`. On focus, and every 10 minutes, a tab compares the two. When they differ, it shows a quiet "A new version is ready, Refresh" toast. It never reloads by itself in the middle of an edit.
3. **A rule for PRs.** Convex deploys before the Worker, so for one release:
   - a public function's arguments may only gain optional fields
   - fields that are removed stay optional in its return value

   Add this to `docs/architecture.md` under Deploy.

Done when: with a tab open on a story, deploying a build that renames chunks and then scrolling to a travel scene reloads once and lands on the same step.

### Step 3: Network blips are invisible (M, fixes 7–8)

1. **Connection pill.** A `useConnection()` hook built on `convex.connectionState()`. After 3 s disconnected (or when `navigator.onLine` is false), the app header shows "Offline, changes will save when you're back". Save buttons stay enabled, because Convex queues the mutations. AI and voice buttons are turned off while offline, with that reason.
2. **Media retries.** `use-media-url.ts` retries a failed fetch up to 3 times (1 s, 3 s, 9 s). It retries again on the `online` event and when the auth token changes, without waiting for a remount.
3. **Upload retries.** `src/lib/upload.ts` retries a network error or 5xx up to 3 times with backoff, honours `Retry-After` on 429, and never retries other 4xx. The thumbnail upload gets one retry.
4. Do plans **007** (bytes left in R2 when confirm fails) and **008** (the video cap stops the photos) here.

Done when: in DevTools, going offline and back mid-story shows the pill, then the photos load; going offline mid-batch finishes the batch with no failures.

### Step 4: Nothing picked or typed is lost (M, fixes 5, 9, 10)

1. **Unsaved-changes guard.** In the moment form, TanStack Router's `useBlocker` (and `beforeunload`) asks before leaving with changes. The form stops deleting its uploads on unmount: they become loose uploads on the shelf, which the sweep already understands.
2. **Draft autosave.** The moment form writes its values to `sessionStorage`, keyed by moment id (or `new:<eventId>`), and offers to restore them.
3. **Same photo, same upload.** `media.sha256` already exists. `reserveUpload` takes the client's hash, and when that file is already `ready` in the experience it returns the existing `mediaId` instead of a new reservation. A second pick of the same 80 photos then costs nothing.
4. **Warn before closing mid-batch.** While `addPhotos` runs, a `beforeunload` warning shows: "Photos are still uploading."
5. **An upload budget.** Give upload confirms their own rate-limit bucket sized to a full experience (`MAX_PHOTOS_PER_EVENT` plus headroom), separate from `writes`. `addPhotos` also waits and retries on that limit's `retryAfter` instead of failing the rest.

Done when: picking 150 photos, closing the tab at 60 and picking them all again leaves exactly 150 photos and no failures.

### Step 5: Pages that don't stall (S–M, fixes 11)

Do plan **004** (the command box reads moments on demand). Replace the upload reservation's scan of up to about 11k `media` rows with the existing aggregates (`plans/README.md`, "Found, not planned yet").

### Step 6: Local dev that stays up (S, fixes 12)

- Split `pnpm dev` into two processes, `convex dev` and `vp dev`, run side by side (`"dev": "pnpm run --parallel '/^dev:(web|convex)$/'"`, and a matching pair in `.claude/launch.json`). A failed push then leaves the web server running.
- Add `pnpm dev:clean`, which kills any `vp dev` on port 3000 and runs `vp dev --force`.

### Later, and only after Steps 1–4: photos with no signal

This is the offline queue in `tasks.md` ("Photos with no signal"): a service worker on `site.webmanifest`, and an IndexedDB queue in `add-photos.ts`. It is the largest piece, and Steps 3–4 (retries, de-duplication, a budget) are what it builds on.

## Auth upgrades (item 4)

The library is on a 2.x line whose schema has changed twice, so some sign-outs can't be avoided while we track it. What we can do:

- Keep `@convex-dev/auth` pinned exactly (it is) and upgrade on purpose, not with the monthly dependency sweep.
- Step 1.5 means a forced sign-out keeps each tab on its page with the sign-in card.
- Deploy auth changes at the quietest hour, from the runbook in `tasks.md`.
- Before the next upgrade, ask upstream whether a sessions migration can replace emptying the table.

## How we'll know

- Errors reported from `RouteError` in Databuddy, per day: they should fall after Step 1 and stay low.
- Worker 5xx on `/api/upload` and `/api/media` in the Cloudflare traces.
- Before each step's PR, run this check by hand and note the results in the PR:
  - deploy while a story is open
  - go offline mid-upload
  - revoke a viewer while they look
  - sign out in another tab
  - import 150 photos twice
