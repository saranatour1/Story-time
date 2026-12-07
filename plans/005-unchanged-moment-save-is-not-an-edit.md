# Plan 005: Saving a moment without changing it is not an edit

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9e995ea..HEAD -- convex/model/moments.ts convex/tests/moment-actions.test.ts`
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

The edit form for a moment always sends every field (place, map pin,
transport, blocks, stops, labels, people). The server marks each one as
changed just because it was sent. So opening a moment and pressing Save
without touching anything stamps it "edited", writes a row to the Activity
log, and makes its journal page look out of date, which triggers a re-layout
of an untouched page and a "moment changed" badge on an edited one. The
server already compares the start time before calling it changed; this plan
does the same for the other fields.

## Current state

- `convex/model/moments.ts` — `writeMomentUpdate` (starts around line 362) is
  the one write behind `moments.update`, the AI command's edits, and agents.
  It builds `docPatch` (what to write) and `fields` (names of changed
  fields). The start time is already compared:

  ```ts
  if (patch.startsAt !== undefined) {
    if (!Number.isFinite(patch.startsAt)) invalid("startsAt", "Pick a date");
    if (patch.startsAt !== moment.startsAt) {
      docPatch.startsAt = patch.startsAt;
      fields.push("startsAt");
    }
  }
  ```

  The other fields are not (around lines 412–467):

  ```ts
  if (patch.place !== undefined) {
    docPatch.place = await encodePlace(event, patch.place);
    fields.push("place");
    docPatch.geo = await encodeGeo(event, patch.geo, {
      field: "geo",
      hasPlace: docPatch.place !== undefined,
    });
    if (docPatch.geo !== undefined || moment.geo !== undefined) fields.push("geo");
  }

  if (patch.transport !== undefined) {
    docPatch.transport = patch.transport ?? undefined;
    fields.push("transport");
  }

  if (patch.labels !== undefined) {
    const labels = await encodeLabels(event, patch.labels);
    docPatch.labels = labels.length > 0 ? labels : undefined;
    fields.push("labels");
  }

  if (patch.people !== undefined) {
    const people = [...new Set(patch.people)];
    if (people.length > 50) invalid("people", "Add at most 50 people");
    for (const person of people) {
      // Tagging can't reach past the trip: no names from outside it.
      if ((await getEventAccessFor(ctx, person, event._id)) === null) {
        invalid("people", "Only people on this experience can be added");
      }
    }
    docPatch.people = people.length > 0 ? people : undefined;
    fields.push("people");
  }

  if (patch.blocks !== undefined || patch.stops !== undefined) {
    if (patch.blocks !== undefined) {
      const encoded = await encodeBlocks(ctx, {
        event,
        userId,
        blocks: patch.blocks,
        momentId: moment._id,
        allowEmpty: true,
      });
      docPatch.blocks = encoded.blocks;
      fields.push("blocks");
    }
    if (patch.stops !== undefined) {
      const encoded = await encodeStops(ctx, {
        event,
        userId,
        stops: patch.stops,
        momentId: moment._id,
      });
      docPatch.stops = encoded.stops.length > 0 ? encoded.stops : undefined;
      fields.push("stops");
    }
    const after = {
      blocks: docPatch.blocks ?? moment.blocks,
      stops: "stops" in docPatch ? docPatch.stops : moment.stops,
    };
    // ... empty check, then media attach/detach from `after` ...
  }

  if (fields.length === 0 && tzOffsetMinutes === undefined) return { removedMediaIds: [] };
  // Only a real field change counts as an edit: an offset alone leaves no "edited" mark.
  if (fields.length > 0) docPatch.lastEdit = lastEditOf(actor, Date.now());
  ```

- Why a plain `===` cannot be used: place, map pin, labels and the text
  inside blocks and stops are stored encrypted. An encrypted value is an
  object `{ iv: string, ct: string, v: number }` (`vEncrypted` in
  `convex/schema.ts`), and every encryption uses a fresh random `iv`, so two
  encryptions of the same words never match. They must be decrypted to compare.
- `decryptText(eventId, value)` from `convex/lib/crypto.ts` returns the plain
  string of an encrypted value. The map pin is encrypted the same way (its
  plain text is JSON), so `decryptText` works on it too. `Encrypted` is the
  type exported from `convex/lib/crypto.ts`.
- A `ctx.db.patch` with a key set to `undefined` removes that field. The
  current code relies on this to clear `geo`, `labels`, `stops`, `people`,
  `transport`. Keep that.
- Tests: `convex/tests/moment-actions.test.ts`. The pattern to copy is the
  test "an offset alone is stored with no edit mark and no change log row"
  (around line 567): it creates a moment, runs
  `await t.finishAllScheduledFunctions(() => undefined)`, counts rows in
  `changes`, updates, then asserts `moment?.editedAt` is undefined and the
  count is unchanged.
- Read `convex/_generated/ai/guidelines.md` before editing Convex code.

## Commands you will need

| Purpose      | Command                                         | Expected on success |
| ------------ | ----------------------------------------------- | ------------------- |
| Moment tests | `pnpm test convex/tests/moment-actions.test.ts` | all pass            |
| Typecheck    | `pnpm typecheck`                                | exit 0              |
| Lint         | `pnpm lint`                                     | exit 0              |
| All tests    | `pnpm test`                                     | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `convex/model/moments.ts` (`writeMomentUpdate` and one new local helper)
- `convex/tests/moment-actions.test.ts`

**Out of scope** (do NOT touch):

- `src/components/event/moment-form.tsx` — the form keeps sending every
  field; the server decides what changed.
- `convex/lib/blocks.ts`, `convex/lib/crypto.ts`.
- `convex/model/journal.ts` — the stale-page logic is correct once `lastEdit`
  stops moving.
- The `startsAt` and `tzOffsetMinutes` handling.

## Git workflow

- Branch: `fix/unchanged-save-not-an-edit`, cut from `master`.
- One commit, plain-sentence message, for example:
  `A moment saved without a change is not marked edited`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Write the failing test

Add next to the "an offset alone..." test in `convex/tests/moment-actions.test.ts`:

```ts
test("saving a moment as it already is leaves no edit mark and no change log row", async () => {
  const { t, owner, eventId } = await setup();
  const same = {
    place: "Fushimi Inari",
    geo: { lat: 34.967, lng: 135.773 },
    transport: null,
    blocks: [{ type: "note" as const, text: "A thousand gates" }],
    stops: [],
    labels: ["shrine"],
    people: [],
  };
  const momentId = await owner.mutation(api.api.moments.create, {
    eventId,
    startsAt: KYOTO_MORNING,
    tzOffsetMinutes: 540,
    place: same.place,
    geo: same.geo,
    blocks: same.blocks,
    labels: same.labels,
  });
  await t.finishAllScheduledFunctions(() => undefined);
  const logBefore = (await t.run((ctx) => ctx.db.query("changes").take(500))).length;

  await owner.mutation(api.api.moments.update, { momentId, ...same });
  const [unchanged] = await owner.query(api.api.moments.list, { eventId });
  expect(unchanged?.editedAt).toBeUndefined();
  expect((await t.run((ctx) => ctx.db.query("changes").take(500))).length).toBe(logBefore);

  // A real change still counts, and names only what changed.
  await owner.mutation(api.api.moments.update, {
    momentId,
    ...same,
    blocks: [{ type: "note" as const, text: "Ten thousand gates" }],
  });
  const [edited] = await owner.query(api.api.moments.list, { eventId });
  expect(edited?.editedAt).toBeGreaterThan(0);
  const last = (await t.run((ctx) => ctx.db.query("changes").take(500))).at(-1);
  expect(last).toMatchObject({ entity: "moment", action: "update", fields: ["blocks"] });
});
```

If `moments.create` rejects `labels` or `geo` as arguments, open the
`momentCreate` validator in `convex/model/moments.ts` and use the argument
names it defines; if `moments.update` rejects `transport: null`, drop that
key from `same`.

**Verify**: `pnpm test convex/tests/moment-actions.test.ts` → the new test
FAILS on `expect(unchanged?.editedAt).toBeUndefined()`.

### Step 2: Add a comparison helper

In `convex/model/moments.ts`, above `writeMomentUpdate`, add (and import
`type Encrypted` from `../lib/crypto` if the file does not already):

```ts
// What a stored value says. An encrypted value never repeats (each write has
// a fresh iv), so two values are compared by what they decrypt to.
const plainOf = async (eventId: Id<"events">, value: unknown): Promise<unknown> => {
  if (Array.isArray(value)) return Promise.all(value.map((item) => plainOf(eventId, item)));
  if (value === null || typeof value !== "object") return value;
  const fields = value as Record<string, unknown>;
  if (
    Object.keys(fields).length === 3 &&
    typeof fields.iv === "string" &&
    typeof fields.ct === "string" &&
    typeof fields.v === "number"
  ) {
    return decryptText(eventId, fields as Encrypted);
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(fields).sort()) {
    if (fields[key] !== undefined) out[key] = await plainOf(eventId, fields[key]);
  }
  return out;
};

const sameStored = async (eventId: Id<"events">, a: unknown, b: unknown): Promise<boolean> =>
  JSON.stringify(await plainOf(eventId, a)) === JSON.stringify(await plainOf(eventId, b));
```

(`JSON.stringify(undefined)` is `undefined`, so two missing values compare equal.)

**Verify**: `pnpm typecheck` → exit 0

### Step 3: Only name a field when its value differs

Rewrite the five blocks quoted in "Current state" so each computes the new
value first, compares it with the stored one, and only then sets `docPatch`
and pushes to `fields`. Target shape:

```ts
if (patch.place !== undefined) {
  const place = await encodePlace(event, patch.place);
  if (!(await sameStored(event._id, moment.place, place))) {
    docPatch.place = place;
    fields.push("place");
  }
  const geo = await encodeGeo(event, patch.geo, { field: "geo", hasPlace: place !== undefined });
  if (!(await sameStored(event._id, moment.geo, geo))) {
    docPatch.geo = geo;
    fields.push("geo");
  }
}

if (patch.transport !== undefined) {
  const transport = patch.transport ?? undefined;
  if (transport !== moment.transport) {
    docPatch.transport = transport;
    fields.push("transport");
  }
}

if (patch.labels !== undefined) {
  const encoded = await encodeLabels(event, patch.labels);
  const labels = encoded.length > 0 ? encoded : undefined;
  if (!(await sameStored(event._id, moment.labels, labels))) {
    docPatch.labels = labels;
    fields.push("labels");
  }
}
```

For `people`: keep the validation loop exactly as it is, then

```ts
const next = people.length > 0 ? people : undefined;
if (!(await sameStored(event._id, moment.people, next))) {
  docPatch.people = next;
  fields.push("people");
}
```

For `blocks` and `stops`: keep the `encodeBlocks` / `encodeStops` calls, then
set `docPatch.blocks` / `docPatch.stops` and push the field name only when
`!(await sameStored(event._id, moment.blocks, encoded.blocks))` (and the same
for stops against `moment.stops`, using the `encoded.stops.length > 0 ? encoded.stops : undefined`
value). Leave the `after = { ... }` object, the "Add something to share"
check and the media attach/detach loop unchanged: they read
`docPatch.blocks ?? moment.blocks` and `"stops" in docPatch`, which stay
correct when nothing was set.

Important: `hasPlace` must use the local `place` variable, not `docPatch.place`,
because `docPatch.place` is no longer set when the place did not change.

If `transport` is an object rather than a string in the schema (check the
`moments` table in `convex/schema.ts`), compare it with `sameStored` instead of `!==`.

**Verify**: `pnpm test convex/tests/moment-actions.test.ts` → all pass,
including the new test.

### Step 4: Full checks

**Verify**: `pnpm typecheck && pnpm lint && pnpm test` → exit 0

## Test plan

- New test (Step 1): unchanged save leaves no mark and no log row; a changed
  note still marks the edit and logs only `blocks`.
- Existing tests in `moment-actions.test.ts`, `actors.test.ts`,
  `command.test.ts` and `journal.test.ts` exercise real edits and must still pass.

## Done criteria

- [ ] `pnpm test convex/tests/moment-actions.test.ts` passes, including the new test
- [ ] `pnpm typecheck && pnpm lint && pnpm test` exits 0
- [ ] In `writeMomentUpdate`, every `fields.push(` is inside an `if` that compares with the stored value (`grep -n "fields.push" convex/model/moments.ts` and read each)
- [ ] `git status --short` shows only the two in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `writeMomentUpdate` no longer matches the excerpts.
- An existing test fails because it expects a field name in `fields` for a
  value that did not change. Report the test name; do not edit it.
- A stored value is neither plain, nor `{ iv, ct, v }`, nor a nested mix of
  the two (the helper would then compare wrongly).

## Maintenance notes

- Cost: an update now decrypts the stored and the new value of each field it
  was sent. A moment has at most 20 blocks and 10 stops, so this is small.
- If a new encrypted field is added to moments, compare it with `sameStored`
  the same way.
- Not in this plan: the form could send only what the person changed, which
  would save the work entirely. The server check is the root fix because the
  AI command and agents use the same write.
