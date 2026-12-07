# Plan 004: The experience page stops loading every moment up front

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- src/components/event/command-bar.tsx "src/routes/_app/e.\$id.index.tsx"`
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

The moments list on an experience page is paged, 30 at a time, precisely so
that a long trip does not decrypt every moment on each visit. Two other
things on the same page undo that: the route loader prefetches the full
`moments.list` query, and the command box (always mounted above the list)
subscribes to it. `moments.list` reads every moment of the trip, decrypts
its place, notes and labels, and looks up authors, and it re-runs on every
moment write. The command box only needs the list while a request is being
typed or a plan is showing. This plan makes it wait until then, and drops
the prefetch.

## Current state

- `src/components/event/command-bar.tsx` — the box above the moments. Today
  (line 61 onward):

  ```tsx
  export const CommandBar = ({
    event,
    openMomentId,
  }: {
    event: EventView;
    openMomentId?: string;
  }) => {
    const token = useAuthToken();
    const adding = canAddTo(event);
    const { data: moments } = useQuery(queries.moments.list({ eventId: event._id }));
    const { data: shelf } = useQuery(
      queries.media.unattached(adding ? { eventId: event._id } : "skip"),
    );
    const createMoment = useMutation(api.moments.create);
    const apply = useMutation(api.ai.command.apply);
    const propose = useAction(api.ai.command.propose);
    const [text, setText] = useState("");
    const [phase, setPhase] = useState<"idle" | "reading" | "applying">("idle");
    const [plan, setPlan] = useState<Plan | null>(null);
  ```

  `moments` is used in exactly three places in this file:

  ```tsx
  const lines = plan?.ops.map((op) => describeOp(op, moments ?? [])) ?? [];
  ```

  ```tsx
  const open = moments?.find((m) => m._id === openMomentId)?.geo;
  ```

  ```tsx
  title={moments !== undefined && moments.length > 0 ? undefined : "Press / to write here"}
  ```

- `EventView` (the `event` prop) has a numeric `momentCount`; other
  components already use it, for example
  `src/components/event/timeline.tsx:124`: `if (event.momentCount === 0) return <Empty event={event} />;`.
- A query is skipped by passing the string `"skip"`. The exemplar is
  `src/components/event/timeline.tsx:55`:

  ```tsx
  const { data: all } = useQuery(queries.moments.list(searching ? { eventId: event._id } : "skip"));
  ```

- `src/routes/_app/e.$id.index.tsx` — the experience page. Its loader (around line 192):

  ```tsx
  // Started together, rather than the moments waiting on the experience.
  loader: ({ context: { prefetch }, params }) => {
    const eventId = params.id as Id<"events">;
    prefetch(queries.events.get({ eventId }));
    prefetch(queries.moments.list({ eventId }));
    prefetch(queries.journal.unpaged({ eventId }));
  },
  ```

  The list on this page (`Timeline`) reads `api.moments.page` through
  `usePaginatedQuery`, not `moments.list`, so this prefetch feeds only the
  command box and the edit panel.

- Other readers of `queries.moments.list` that must keep working unchanged:
  `src/components/event/itinerary-panel.tsx` (the edit panel; mounted only
  while a moment is being edited), `src/components/journal/book.tsx`,
  `src/routes/e.$id.story.tsx`, `src/routes/_app/e.$id.journal.tsx`.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0              |
| Lint      | `pnpm lint`      | exit 0              |
| Tests     | `pnpm test`      | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `src/components/event/command-bar.tsx`
- `src/routes/_app/e.$id.index.tsx` (the one `prefetch` line and its comment)

**Out of scope** (do NOT touch):

- `convex/` — no backend change.
- `itinerary-panel.tsx`, `book.tsx`, `e.$id.story.tsx`, `e.$id.journal.tsx`
  and their loaders: those pages really do need every moment.
- `src/lib/queries.ts`.

## Git workflow

- Branch: `perf/command-box-moments-on-demand`, cut from `master`.
- One commit, plain-sentence message, for example:
  `The box reads the moments only while a request is being written`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Skip the query until it is needed

In `src/components/event/command-bar.tsx`:

1. Delete the line
   `const { data: moments } = useQuery(queries.moments.list({ eventId: event._id }));`
   from where it is.
2. Directly after the line `const [plan, setPlan] = useState<Plan | null>(null);` add:

   ```tsx
   // Every moment, decrypted, is a heavy read: only while there are words to
   // send or a plan to describe. The list below pages on its own.
   const { data: moments } = useQuery(
     queries.moments.list(text.trim() !== "" || plan !== null ? { eventId: event._id } : "skip"),
   );
   ```

3. Change the `title` prop on the `<Input>` to use the count the event
   already carries:

   ```tsx
   title={event.momentCount > 0 ? undefined : "Press / to write here"}
   ```

Leave the other two uses of `moments` exactly as they are; both already
handle `undefined`.

**Verify**: `pnpm typecheck` → exit 0. `grep -c "queries.moments.list" src/components/event/command-bar.tsx` → `1`. `grep -c '"skip"' src/components/event/command-bar.tsx` → `2`.

### Step 2: Drop the prefetch

In `src/routes/_app/e.$id.index.tsx`, delete the line
`prefetch(queries.moments.list({ eventId }));` from the loader. Keep the
other two `prefetch` calls and the comment above the loader.

**Verify**: `grep -c "moments.list" "src/routes/_app/e.\$id.index.tsx"` → `0`

### Step 3: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0. If lint
reports `queries` as unused in `e.$id.index.tsx`, it is not: it is still used
by the two remaining `prefetch` lines; re-read your edit.

## Test plan

No unit test covers a subscription's existence, and adding a component-test
harness is out of scope. Verification is by the greps above plus the checks.
If the operator can run the app: open an experience with moments, open the
browser's network tab on the Convex websocket, and confirm no `moments:list`
subscription appears until a character is typed in the box.

## Done criteria

- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] `grep -c "moments.list" "src/routes/_app/e.\$id.index.tsx"` → `0`
- [ ] The `moments.list` query in `command-bar.tsx` passes `"skip"` unless `text.trim() !== "" || plan !== null`
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `moments` is used in `command-bar.tsx` in more than the three places quoted
  above (a new use may need the list before any text is typed).
- `EventView` has no `momentCount` field (typecheck fails on Step 1.3).
- A test fails that asserts the loader prefetches `moments.list`.

## Maintenance notes

- A plan's lines are described from `moments`; while the query is still
  loading after the first keystroke, `describeOp` gets an empty list. That
  was already possible on a slow connection and the request round trip is
  far longer than the query, so it is not handled further here.
- Follow-up not in this plan: `api.ai.command.propose` could return the data
  the plan preview needs, so the box never reads the full list at all.
- The edit panel (`itinerary-panel.tsx`) now loads `moments.list` when it
  opens instead of finding it prefetched; it already shows a skeleton while
  loading.
