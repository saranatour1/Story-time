import type { Infer } from "convex/values";
import type { vTransport } from "../schema";
import type { Geo } from "./crypto";
import { distanceMeters } from "./geo";

export type Transport = Infer<typeof vTransport>;

// One stop of a moment, already decrypted and cut down to what this reader
// may see: `photos` leaves out hidden ones the reader isn't allowed.
export type YearStop = {
  at: number;
  place?: string;
  geo?: Geo;
  transport?: Transport;
  photos: string[];
  videos: number;
  words: number;
  moods: string[];
};

export type YearMoment = {
  experienceId: string;
  authorId: string;
  startsAt: number;
  tz: number;
  people: string[];
  stops: YearStop[];
};

export type YearExperience = { id: string; title: string };

const DAY_MS = 86_400_000;
const TOP = 5;
const MAX_EXPERIENCES = 12;
const MAX_POINTS = 400;
const COLLAGE = 9;

export const yearStart = (year: number) => Date.UTC(year, 0, 1);
export const daysInYear = (year: number) => (yearStart(year + 1) - yearStart(year)) / DAY_MS;

const local = (ms: number, tz: number) => new Date(ms + tz * 60_000);
const dayIndex = (year: number, ms: number, tz: number) =>
  Math.floor((ms + tz * 60_000 - yearStart(year)) / DAY_MS);

export const wordCount = (text: string): number => {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/).length;
};

const evenly = <T>(items: T[], n: number): T[] => {
  if (items.length <= n) return items;
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]!);
};

const ranked = <T extends { count: number }>(items: Iterable<T>, top: number): T[] =>
  [...items].sort((a, b) => b.count - a.count).slice(0, top);

const firstPhoto = (stops: YearStop[]) => stops.flatMap((s) => s.photos)[0];
const firstPlace = (stops: YearStop[]) => stops.find((s) => s.place)?.place;

export const longestRun = (days: number[]): { days: number; from: number } => {
  let best = { days: 0, from: 0 };
  let run = 0;
  days.forEach((n, i) => {
    run = n > 0 ? run + 1 : 0;
    if (run > best.days) best = { days: run, from: i - run + 1 };
  });
  return best;
};

// Everything the year adds up to, from the moments a person could see in it.
export const unwrapYear = ({
  year,
  me,
  experiences,
  moments,
}: {
  year: number;
  me: string;
  experiences: YearExperience[];
  moments: YearMoment[];
}) => {
  const sorted = [...moments].sort((a, b) => a.startsAt - b.startsAt);
  const titles = new Map(experiences.map((e) => [e.id, e.title]));

  const days = Array.from({ length: daysInYear(year) }, () => 0);
  const months = Array.from({ length: 12 }, () => 0);
  const hours = Array.from({ length: 24 }, () => 0);
  const dayPhotos = new Map<number, number>();
  const dayFirst = new Map<number, YearMoment>();
  const dayByExperience = new Map<number, Map<string, number>>();

  const places = new Map<string, { name: string; count: number; mediaId?: string }>();
  const moods = new Map<string, { mood: string; count: number }>();
  const people = new Map<string, { userId: string; count: number }>();
  const perExperience = new Map<
    string,
    {
      id: string;
      moments: number;
      photos: number;
      days: Set<number>;
      from: number;
      to: number;
      tz: number;
      coverMediaId?: string;
    }
  >();
  const located = new Map<string, Array<{ at: number; geo: Geo; transport?: Transport }>>();
  const photoTimeline: string[] = [];

  let photos = 0;
  let videos = 0;
  let words = 0;
  let stopsCount = 0;
  let mine = 0;
  let myPhotos = 0;

  for (const m of sorted) {
    const day = dayIndex(year, m.startsAt, m.tz);
    const at = local(m.startsAt, m.tz);
    const momentPhotos = m.stops.reduce((n, s) => n + s.photos.length, 0);
    if (day >= 0 && day < days.length) {
      days[day]! += 1;
      dayPhotos.set(day, (dayPhotos.get(day) ?? 0) + momentPhotos);
      if (!dayFirst.has(day)) dayFirst.set(day, m);
      const byExperience = dayByExperience.get(day) ?? new Map<string, number>();
      byExperience.set(m.experienceId, (byExperience.get(m.experienceId) ?? 0) + 1);
      dayByExperience.set(day, byExperience);
    }
    months[at.getUTCMonth()]! += 1;
    hours[at.getUTCHours()]! += 1;

    photos += momentPhotos;
    if (m.authorId === me) {
      mine += 1;
      myPhotos += momentPhotos;
    }

    const trip = perExperience.get(m.experienceId) ?? {
      id: m.experienceId,
      moments: 0,
      photos: 0,
      days: new Set<number>(),
      from: m.startsAt,
      to: m.startsAt,
      tz: m.tz,
    };
    trip.moments += 1;
    trip.photos += momentPhotos;
    trip.days.add(day);
    trip.to = Math.max(trip.to, m.startsAt);
    trip.coverMediaId ??= firstPhoto(m.stops);
    perExperience.set(m.experienceId, trip);

    const companions = new Set(m.people);
    if (m.authorId !== me) companions.add(m.authorId);
    companions.delete(me);
    for (const userId of companions) {
      const p = people.get(userId) ?? { userId, count: 0 };
      p.count += 1;
      people.set(userId, p);
    }

    for (const stop of m.stops) {
      stopsCount += 1;
      videos += stop.videos;
      words += stop.words;
      photoTimeline.push(...stop.photos);
      for (const mood of stop.moods) {
        const entry = moods.get(mood) ?? { mood, count: 0 };
        entry.count += 1;
        moods.set(mood, entry);
      }
      const name = stop.place?.trim();
      if (name) {
        const key = name.toLocaleLowerCase();
        const entry = places.get(key) ?? { name, count: 0 };
        entry.count += 1;
        entry.mediaId ??= stop.photos[0];
        places.set(key, entry);
      }
      if (stop.geo) {
        const list = located.get(m.experienceId) ?? [];
        list.push({ at: stop.at, geo: stop.geo, transport: stop.transport });
        located.set(m.experienceId, list);
      }
    }
  }

  // A leg counts toward the way you got to where it ends, as in the story.
  const byTransport = new Map<Transport | "unknown", { km: number; legs: number }>();
  let meters = 0;
  const points: Geo[] = [];
  const seen = new Set<string>();
  for (const list of located.values()) {
    list.sort((a, b) => a.at - b.at);
    list.forEach((p, i) => {
      const key = `${p.geo.lat.toFixed(2)},${p.geo.lng.toFixed(2)}`;
      if (!seen.has(key)) {
        seen.add(key);
        points.push({ lat: Number(p.geo.lat.toFixed(2)), lng: Number(p.geo.lng.toFixed(2)) });
      }
      const prev = list[i - 1];
      if (!prev) return;
      const d = distanceMeters(prev.geo, p.geo);
      if (d < 1) return;
      meters += d;
      const kind = p.transport ?? "unknown";
      const entry = byTransport.get(kind) ?? { km: 0, legs: 0 };
      entry.km += d / 1000;
      entry.legs += 1;
      byTransport.set(kind, entry);
    });
  }

  let busiest: number | undefined;
  days.forEach((n, i) => {
    if (n === 0) return;
    if (
      busiest === undefined ||
      n > days[busiest]! ||
      (n === days[busiest] && (dayPhotos.get(i) ?? 0) > (dayPhotos.get(busiest) ?? 0))
    ) {
      busiest = i;
    }
  });
  const busiestDay = (() => {
    if (busiest === undefined) return undefined;
    const first = dayFirst.get(busiest)!;
    const top = [...(dayByExperience.get(busiest) ?? new Map<string, number>())].sort(
      (a, b) => b[1] - a[1],
    )[0];
    const onDay = sorted.filter((m) => dayIndex(year, m.startsAt, m.tz) === busiest);
    return {
      day: busiest,
      moments: days[busiest]!,
      photos: dayPhotos.get(busiest) ?? 0,
      title: top ? titles.get(top[0]) : undefined,
      place: onDay.map((m) => firstPlace(m.stops)).find((p) => p !== undefined),
      mediaId: onDay.map((m) => firstPhoto(m.stops)).find((p) => p !== undefined),
      startsAt: first.startsAt,
      tz: first.tz,
    };
  })();

  const ends = (m: YearMoment | undefined) =>
    m && {
      startsAt: m.startsAt,
      tz: m.tz,
      title: titles.get(m.experienceId),
      place: firstPlace(m.stops),
      mediaId: firstPhoto(m.stops),
    };

  const trips = [...perExperience.values()]
    .sort((a, b) => b.moments - a.moments || b.photos - a.photos || a.from - b.from)
    .slice(0, MAX_EXPERIENCES)
    .map(({ days: d, ...trip }) => ({ ...trip, title: titles.get(trip.id) ?? "", days: d.size }));

  return {
    year,
    totals: {
      moments: sorted.length,
      photos,
      videos,
      words,
      stops: stopsCount,
      experiences: perExperience.size,
      places: places.size,
      days: days.filter((n) => n > 0).length,
      mine,
      myPhotos,
    },
    days,
    months,
    hours,
    streak: longestRun(days),
    busiestDay,
    distanceKm: Math.round(meters / 1000),
    transports: [...byTransport]
      .map(([transport, t]) => ({ transport, km: Math.round(t.km), legs: t.legs }))
      .sort((a, b) => b.km - a.km || b.legs - a.legs),
    places: ranked(places.values(), TOP).map((p) => ({
      name: p.name,
      visits: p.count,
      mediaId: p.mediaId,
    })),
    experiences: trips,
    people: ranked(people.values(), TOP).map((p) => ({ userId: p.userId, moments: p.count })),
    moods: ranked(moods.values(), TOP),
    first: ends(sorted[0]),
    last: sorted.length > 1 ? ends(sorted.at(-1)) : undefined,
    collage: evenly(photoTimeline, COLLAGE),
    points: evenly(points, MAX_POINTS),
  };
};

export type Unwrapped = ReturnType<typeof unwrapYear>;
