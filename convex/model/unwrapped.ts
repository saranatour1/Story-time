import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { getUserId, isBlocked, seesAllOf, type EventRole } from "../lib/access";
import { invalid } from "../lib/blocks";
import { decryptGeo, decryptText } from "../lib/crypto";
import { momentsToRead } from "../lib/limits";
import { localYear } from "../lib/monthDay";
import { unwrapYear, wordCount, yearStart, type YearMoment, type YearStop } from "../lib/unwrapped";

// The widest time-zone offset either side of UTC, so a moment late on New
// Year's Eve in Kiribati or Samoa still lands in its own year.
const EDGE_MS = 14 * 60 * 60 * 1000;

const experiencesOf = async (ctx: QueryCtx, userId: Id<"users">) => {
  const owned = await ctx.db
    .query("events")
    .withIndex("by_owner", (q) => q.eq("ownerId", userId))
    .take(100);
  const grants = await ctx.db
    .query("sessions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .take(100);
  const all: Array<{ event: Doc<"events">; role: EventRole }> = owned.map((event) => ({
    event,
    role: "owner",
  }));
  for (const grant of grants) {
    if (grant.revokedAt !== undefined) continue;
    const event = await ctx.db.get("events", grant.eventId);
    if (event === null || (await isBlocked(ctx, event.ownerId))) continue;
    all.push({ event, role: grant.role });
  }
  return all;
};

type StoredStop = Pick<Doc<"moments">, "place" | "geo" | "transport" | "blocks"> & {
  startsAt?: number;
};

// A stop as this reader may see it, plus how many of its blocks they see.
const stopFor = async (
  event: Doc<"events">,
  stop: StoredStop,
  at: number,
  seesAll: boolean,
): Promise<YearStop & { shown: number }> => {
  const photos: string[] = [];
  const moods: string[] = [];
  let videos = 0;
  let words = 0;
  let shown = 0;
  for (const block of stop.blocks) {
    if ((block.type === "photo" || block.type === "video") && block.hidden === true && !seesAll) {
      continue;
    }
    shown += 1;
    if (block.type === "photo") photos.push(block.mediaId);
    else if (block.type === "video") videos += 1;
    else if (block.type === "note") words += wordCount(await decryptText(event._id, block.text));
    else if (block.type === "feeling") {
      words += wordCount(await decryptText(event._id, block.text));
      if (block.mood) moods.push(block.mood);
    }
  }
  return {
    at: stop.startsAt ?? at,
    place: stop.place ? await decryptText(event._id, stop.place) : undefined,
    geo: stop.geo ? await decryptGeo(event._id, stop.geo) : undefined,
    transport: stop.transport,
    photos,
    videos,
    words,
    moods,
    shown,
  };
};

// A person's year across every experience they own or were invited to: the
// moments in it they may see, as the story shows them (archived ones left
// out). Places and notes are read here and only totals leave.
const year = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.year) || args.year < 1970 || args.year > 9999) {
      invalid("year", "Pick a year between 1970 and 9999");
    }
    const userId = await getUserId(ctx);
    if (userId === null) return null;

    const experiences = await experiencesOf(ctx, userId);
    const moments: YearMoment[] = [];
    for (const { event, role } of experiences) {
      const rows = await ctx.db
        .query("moments")
        .withIndex("by_event_and_startsAt", (q) =>
          q
            .eq("eventId", event._id)
            .gte("startsAt", yearStart(args.year) - EDGE_MS)
            .lt("startsAt", yearStart(args.year + 1) + EDGE_MS),
        )
        .take(momentsToRead(event.momentCount));
      for (const m of rows) {
        if (m.archived === true || localYear(m.startsAt, m.tzOffsetMinutes) !== args.year) continue;
        const seesAll = seesAllOf({ userId, role }, m);
        const stops = await Promise.all(
          [m, ...(m.stops ?? [])].map((stop) => stopFor(event, stop, m.startsAt, seesAll)),
        );
        if (stops.every((stop) => stop.shown === 0)) continue;
        moments.push({
          experienceId: event._id,
          authorId: m.authorId,
          startsAt: m.startsAt,
          tz: m.tzOffsetMinutes ?? 0,
          people: m.people ?? [],
          stops,
        });
      }
    }

    const result = unwrapYear({
      year: args.year,
      me: userId,
      experiences: experiences.map(({ event }) => ({ id: event._id, title: event.title })),
      moments,
    });
    const people = await Promise.all(
      result.people.map(async (p) => {
        const id = ctx.db.normalizeId("users", p.userId);
        const user = id === null ? null : await ctx.db.get("users", id);
        return {
          ...p,
          name: user?.displayName,
          imageUrl: user?.imageUrl,
          imageMediaId: user?.imageMediaId,
        };
      }),
    );
    return { ...result, people };
  },
});

export const unwrappedApi = { year };
