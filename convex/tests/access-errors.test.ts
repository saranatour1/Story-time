/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import aggregateTest from "@convex-dev/aggregate/test";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { api } from "../_generated/api";
import { AGGREGATES } from "../lib/aggregates";
import schema from "../schema";
import { signInAs } from "./session.helper";

const modules = import.meta.glob(["../**/*.ts", "../**/*.js", "!../**/*.test.ts"]);

beforeAll(() => {
  process.env.ENCRYPTION_MASTER_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
});

const NOT_FOUND = { data: { code: "NOT_FOUND", message: "Experience not found" } };
const SIGNED_OUT = { data: { code: "UNAUTHENTICATED", message: "Sign in to carry on." } };

const setup = async () => {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  for (const name of AGGREGATES) aggregateTest.register(t, name);
  const make = (displayName: string) => t.run((ctx) => ctx.db.insert("users", { displayName }));
  const [ownerId, viewerId, strangerId] = [
    await make("Sara"),
    await make("Vee"),
    await make("Stranger"),
  ];
  const as = signInAs(t);
  const owner = await as(ownerId);
  const eventId = await owner.mutation(api.api.events.createDraft, {});
  const sessionId = await t.run((ctx) =>
    ctx.db.insert("sessions", { eventId, userId: viewerId, grantedBy: ownerId, role: "viewer" }),
  );
  return {
    t,
    eventId,
    sessionId,
    owner,
    viewer: await as(viewerId),
    stranger: await as(strangerId),
  };
};

// The app shows the sign-in card or "you no longer have access" from these
// codes, so they have to survive production, where a plain Error's text doesn't.
describe("access errors carry a code the app can act on", () => {
  test("someone signed out is told to sign in, not that the experience is missing", async () => {
    const { t, eventId } = await setup();
    await expect(t.query(api.api.moments.list, { eventId })).rejects.toMatchObject(SIGNED_OUT);
    await expect(
      t.query(api.api.sessions.members, {
        eventId,
        paginationOpts: { numItems: 10, cursor: null },
      }),
    ).rejects.toMatchObject(SIGNED_OUT);
  });

  test("a stranger gets NOT_FOUND, the same as for an id that doesn't exist", async () => {
    const { t, eventId, owner, stranger } = await setup();
    await expect(stranger.query(api.api.moments.list, { eventId })).rejects.toMatchObject(
      NOT_FOUND,
    );
    await expect(stranger.query(api.api.media.unattached, { eventId })).rejects.toMatchObject(
      NOT_FOUND,
    );

    await t.run((ctx) => ctx.db.delete("events", eventId));
    await expect(owner.query(api.api.moments.list, { eventId })).rejects.toMatchObject(NOT_FOUND);
  });

  test("a viewer whose access is revoked gets NOT_FOUND on their next read", async () => {
    const { t, eventId, sessionId, viewer } = await setup();
    await expect(viewer.query(api.api.moments.list, { eventId })).resolves.toEqual([]);

    await t.run((ctx) => ctx.db.patch("sessions", sessionId, { revokedAt: Date.now() }));
    await expect(viewer.query(api.api.moments.list, { eventId })).rejects.toMatchObject(NOT_FOUND);
  });

  test("a viewer is refused contributor reads with NOT_FOUND", async () => {
    const { eventId, viewer } = await setup();
    await expect(viewer.query(api.api.media.unattached, { eventId })).rejects.toMatchObject(
      NOT_FOUND,
    );
  });

  test("editing a deleted moment says the moment is gone", async () => {
    const { eventId, owner } = await setup();
    const momentId = await owner.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 5, 1, 12),
      blocks: [{ type: "note", text: "Landed" }],
    });
    await owner.mutation(api.api.moments.remove, { momentId });
    await expect(
      owner.mutation(api.api.moments.update, { momentId, place: "Lisbon" }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND", message: "Moment not found" } });
  });
});
