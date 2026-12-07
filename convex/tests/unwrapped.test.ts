/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import aggregateTest from "@convex-dev/aggregate/test";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { AGGREGATES } from "../lib/aggregates";
import { daysInYear, longestRun, unwrapYear, wordCount, type YearStop } from "../lib/unwrapped";
import schema from "../schema";
import { signInAs } from "./session.helper";

const modules = import.meta.glob(["../**/*.ts", "../**/*.js", "!../**/*.test.ts"]);

beforeAll(() => {
  process.env.ENCRYPTION_MASTER_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
});

const LISBON = { lat: 38.7223, lng: -9.1393 };
const PORTO = { lat: 41.1579, lng: -8.6291 };

const stop = (over: Partial<YearStop> = {}): YearStop => ({
  at: 0,
  photos: [],
  videos: 0,
  words: 0,
  moods: [],
  ...over,
});

describe("unwrapYear", () => {
  test("counts days, months, hours, places and the longest run of days", () => {
    const at = (month: number, day: number, hour = 12) => Date.UTC(2026, month, day, hour);
    const u = unwrapYear({
      year: 2026,
      me: "me",
      experiences: [{ id: "e1", title: "Portugal" }],
      moments: [
        {
          experienceId: "e1",
          authorId: "me",
          startsAt: at(4, 2, 9),
          tz: 60,
          people: [],
          stops: [stop({ at: at(4, 2, 9), place: "Lisbon", geo: LISBON, photos: ["a", "b"] })],
        },
        {
          experienceId: "e1",
          authorId: "noor",
          startsAt: at(4, 3),
          tz: 60,
          people: [],
          stops: [stop({ at: at(4, 3), place: "lisbon ", photos: ["c"], moods: ["😊"], words: 4 })],
        },
        {
          experienceId: "e1",
          authorId: "me",
          startsAt: at(4, 4),
          tz: 60,
          people: ["noor"],
          stops: [stop({ at: at(4, 4), place: "Porto", geo: PORTO, transport: "train" })],
        },
      ],
    });
    expect(u.totals).toMatchObject({
      moments: 3,
      photos: 3,
      places: 2,
      days: 3,
      mine: 2,
      myPhotos: 2,
      words: 4,
      experiences: 1,
    });
    expect(u.days).toHaveLength(365);
    expect(u.months[4]).toBe(3);
    // 09:00 UTC an hour east of UTC is 10 in the morning there.
    expect(u.hours[10]).toBe(1);
    expect(u.streak).toEqual({ days: 3, from: 121 });
    expect(u.places[0]).toEqual({ name: "Lisbon", visits: 2, mediaId: "a" });
    expect(u.people).toEqual([{ userId: "noor", moments: 2 }]);
    expect(u.moods).toEqual([{ mood: "😊", count: 1 }]);
    expect(u.experiences[0]).toMatchObject({
      id: "e1",
      title: "Portugal",
      moments: 3,
      photos: 3,
      days: 3,
      coverMediaId: "a",
    });
    expect(u.first).toMatchObject({ title: "Portugal", place: "Lisbon", mediaId: "a" });
    expect(u.last).toMatchObject({ place: "Porto" });
  });

  test("a leg's distance goes to the way it ended, within one experience only", () => {
    const u = unwrapYear({
      year: 2026,
      me: "me",
      experiences: [
        { id: "e1", title: "North" },
        { id: "e2", title: "South" },
      ],
      moments: [
        {
          experienceId: "e1",
          authorId: "me",
          startsAt: 1,
          tz: 0,
          people: [],
          stops: [
            stop({ at: Date.UTC(2026, 0, 1), geo: LISBON }),
            stop({ at: Date.UTC(2026, 0, 1, 5), geo: PORTO, transport: "train" }),
          ],
        },
        {
          experienceId: "e2",
          authorId: "me",
          startsAt: 2,
          tz: 0,
          people: [],
          stops: [stop({ at: Date.UTC(2026, 0, 2), geo: LISBON })],
        },
      ],
    });
    expect(u.distanceKm).toBeGreaterThan(270);
    expect(u.distanceKm).toBeLessThan(290);
    expect(u.transports).toEqual([{ transport: "train", km: u.distanceKm, legs: 1 }]);
    expect(u.points).toHaveLength(2);
  });

  test("the busiest day has the most moments, then the most photos", () => {
    const at = (day: number, hour: number) => Date.UTC(2026, 6, day, hour);
    const one = (day: number, hour: number, photos: string[]) => ({
      experienceId: "e1",
      authorId: "me",
      startsAt: at(day, hour),
      tz: 0,
      people: [],
      stops: [stop({ at: at(day, hour), photos, place: `Day ${day}` })],
    });
    const u = unwrapYear({
      year: 2026,
      me: "me",
      experiences: [{ id: "e1", title: "Summer" }],
      moments: [one(1, 9, ["x"]), one(1, 10, []), one(2, 9, ["y", "z"]), one(2, 10, [])],
    });
    expect(u.busiestDay).toMatchObject({
      day: 182,
      moments: 2,
      photos: 2,
      place: "Day 2",
      mediaId: "y",
      title: "Summer",
    });
  });

  test("an empty year is all zeros", () => {
    const u = unwrapYear({ year: 2028, me: "me", experiences: [], moments: [] });
    expect(u.days).toHaveLength(366);
    expect(u.totals.moments).toBe(0);
    expect(u.busiestDay).toBeUndefined();
    expect(u.first).toBeUndefined();
    expect(u.streak).toEqual({ days: 0, from: 0 });
  });

  test("helpers", () => {
    expect(wordCount("  two  words ")).toBe(2);
    expect(wordCount("   ")).toBe(0);
    expect(daysInYear(2024)).toBe(366);
    expect(longestRun([1, 0, 2, 3, 0])).toEqual({ days: 2, from: 2 });
  });
});

const setup = async () => {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  for (const name of AGGREGATES) aggregateTest.register(t, name);
  const make = (displayName: string) => t.run((ctx) => ctx.db.insert("users", { displayName }));
  const [ownerId, helperId, viewerId] = [await make("Sara"), await make("Noor"), await make("Vee")];
  const as = signInAs(t);
  const owner = await as(ownerId);
  const eventId = await owner.mutation(api.api.events.createDraft, {});
  const grant = async (userId: Id<"users">, role: "contributor" | "viewer") =>
    t.run((ctx) => ctx.db.insert("sessions", { eventId, userId, grantedBy: ownerId, role }));
  await grant(helperId, "contributor");
  const viewerSession = await grant(viewerId, "viewer");
  return {
    t,
    eventId,
    ownerId,
    helperId,
    owner,
    helper: await as(helperId),
    viewer: await as(viewerId),
    viewerSession,
  };
};

type Caller = Awaited<ReturnType<typeof setup>>["owner"];

const photo = async (who: Caller, eventId: Id<"events">) => {
  const { mediaId } = await who.mutation(api.api.media.reserveUpload, {
    eventId,
    size: 100,
    mime: "image/jpeg",
  });
  await who.mutation(api.api.media.confirmUpload, { mediaId });
  return mediaId;
};

describe("unwrapped.year", () => {
  test("adds up the year from every experience, decrypting places and notes", async () => {
    const { eventId, owner, helper, helperId } = await setup();
    const shot = await photo(owner, eventId);
    await owner.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 4, 2, 10),
      tzOffsetMinutes: 60,
      place: "Lisbon",
      geo: LISBON,
      blocks: [
        { type: "photo", mediaId: shot },
        { type: "note", text: "Tram 28 up the hill" },
      ],
      stops: [
        {
          place: "Porto",
          geo: PORTO,
          transport: "train",
          blocks: [{ type: "feeling", text: "So happy", mood: "😊" }],
        },
      ],
    });
    await helper.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 4, 3, 10),
      place: "Porto",
      blocks: [{ type: "note", text: "Francesinha" }],
    });
    // Another year, left out.
    await owner.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2025, 11, 31, 12),
      place: "Madrid",
      blocks: [{ type: "note", text: "Last year" }],
    });

    const u = await owner.query(api.api.unwrapped.year, { year: 2026 });
    expect(u).not.toBeNull();
    expect(u!.totals).toMatchObject({
      moments: 2,
      photos: 1,
      words: 8,
      places: 2,
      experiences: 1,
      mine: 1,
    });
    expect(u!.places.map((p) => p.name)).toEqual(["Porto", "Lisbon"]);
    expect(u!.transports[0]?.transport).toBe("train");
    expect(u!.people).toEqual([
      { userId: helperId, moments: 1, name: "Noor", imageUrl: undefined, imageMediaId: undefined },
    ]);
    expect(u!.collage).toEqual([shot]);

    const lastYear = await owner.query(api.api.unwrapped.year, { year: 2025 });
    expect(lastYear!.totals.moments).toBe(1);
  });

  test("a moment late on 31 December counts in its own time zone's year", async () => {
    const { eventId, owner } = await setup();
    // 23:30 on 31 Dec 2026 in UTC−10 is already 2027 in UTC.
    await owner.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2027, 0, 1, 9, 30),
      tzOffsetMinutes: -600,
      blocks: [{ type: "note", text: "Fireworks" }],
    });
    expect((await owner.query(api.api.unwrapped.year, { year: 2026 }))!.totals.moments).toBe(1);
    expect((await owner.query(api.api.unwrapped.year, { year: 2027 }))!.totals.moments).toBe(0);
  });

  test("hidden photos and archived moments stay out for others", async () => {
    const { eventId, owner, helper, viewer } = await setup();
    const [open, hidden] = [await photo(helper, eventId), await photo(helper, eventId)];
    await helper.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 5, 1, 12),
      blocks: [
        { type: "photo", mediaId: open },
        { type: "photo", mediaId: hidden, hidden: true },
      ],
    });
    const archived = await helper.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 5, 2, 12),
      blocks: [{ type: "note", text: "Not for the story" }],
    });
    await helper.mutation(api.api.moments.setArchived, { momentId: archived, archived: true });

    expect((await viewer.query(api.api.unwrapped.year, { year: 2026 }))!.totals).toMatchObject({
      moments: 1,
      photos: 1,
    });
    expect((await viewer.query(api.api.unwrapped.year, { year: 2026 }))!.collage).toEqual([open]);
    // The author sees their hidden photo; the archived moment is out of the story for everyone.
    expect((await helper.query(api.api.unwrapped.year, { year: 2026 }))!.totals).toMatchObject({
      moments: 1,
      photos: 2,
    });
    expect((await owner.query(api.api.unwrapped.year, { year: 2026 }))!.totals.photos).toBe(2);
  });

  test("someone removed from an experience no longer counts it", async () => {
    const { t, eventId, owner, viewer, viewerSession } = await setup();
    await owner.mutation(api.api.moments.create, {
      eventId,
      startsAt: Date.UTC(2026, 5, 1, 12),
      blocks: [{ type: "note", text: "Hello" }],
    });
    expect((await viewer.query(api.api.unwrapped.year, { year: 2026 }))!.totals.moments).toBe(1);
    await t.run((ctx) => ctx.db.patch("sessions", viewerSession, { revokedAt: Date.now() }));
    expect((await viewer.query(api.api.unwrapped.year, { year: 2026 }))!.totals.moments).toBe(0);
  });

  test("signed out gets null, and a nonsense year is refused", async () => {
    const { t, owner } = await setup();
    expect(await t.query(api.api.unwrapped.year, { year: 2026 })).toBeNull();
    await expect(owner.query(api.api.unwrapped.year, { year: 2026.5 })).rejects.toThrow();
  });
});
