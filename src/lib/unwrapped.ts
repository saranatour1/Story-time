import type { FunctionReturnType } from "convex/server";
import type { api } from "@/lib/api";

export type UnwrappedYear = NonNullable<FunctionReturnType<typeof api.unwrapped.year>>;

// Unwrapped opens on the year that is ending: this one from February, last
// year through January.
export const seasonYear = (now: Date): number =>
  now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();

// Home offers it from 1 December to 31 January.
export const inSeason = (now: Date): boolean => now.getMonth() === 11 || now.getMonth() === 0;

const utc = { timeZone: "UTC" } as const;

export const dayOfYearDate = (year: number, day: number): Date =>
  new Date(Date.UTC(year, 0, 1 + day));

export const formatDayOfYear = (
  year: number,
  day: number,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
): string => dayOfYearDate(year, day).toLocaleDateString(undefined, { ...opts, ...utc });

export const monthName = (month: number, style: "long" | "short" | "narrow" = "long"): string =>
  new Date(Date.UTC(2000, month, 1)).toLocaleDateString(undefined, { month: style, ...utc });

export const hourName = (hour: number): string =>
  new Date(Date.UTC(2000, 0, 1, hour)).toLocaleTimeString(undefined, { hour: "numeric", ...utc });

export const peakIndex = (counts: number[]): number =>
  counts.reduce((best, n, i) => (n > (counts[best] ?? 0) ? i : best), 0);

const EARTH_KM = 40_075;
const MOON_KM = 384_400;
const MARATHON_KM = 42.195;

export const distanceLine = (km: number): string => {
  if (km >= MOON_KM) return `That's ${(km / MOON_KM).toFixed(1)} times the way to the Moon.`;
  if (km >= EARTH_KM) return `That's ${(km / EARTH_KM).toFixed(1)} times around the Earth.`;
  const share = Math.round((km / EARTH_KM) * 100);
  if (share >= 1) return `That's ${share}% of the way around the Earth.`;
  const marathons = Math.round(km / MARATHON_KM);
  if (marathons >= 2) return `That's ${marathons} marathons, back to back.`;
  return `That's ${Math.max(1, Math.round((km * 1000) / 400))} laps of a running track.`;
};

export type Persona = { name: string; line: string; peak: number };

// When in the day the moments happened, by the busiest three hours.
export const persona = (hours: number[]): Persona => {
  let start = 0;
  let best = -1;
  for (let h = 0; h < 24; h++) {
    const sum = (hours[h] ?? 0) + (hours[(h + 1) % 24] ?? 0) + (hours[(h + 2) % 24] ?? 0);
    if (sum > best) {
      best = sum;
      start = h;
    }
  }
  const peak = (start + 1) % 24;
  if (peak >= 5 && peak < 9)
    return { peak, name: "Early bird", line: "You were out before the crowds." };
  if (peak >= 9 && peak < 12)
    return { peak, name: "Morning wanderer", line: "Coffee first, then the whole day ahead." };
  if (peak >= 12 && peak < 16)
    return { peak, name: "Afternoon explorer", line: "The middle of the day was yours." };
  if (peak >= 16 && peak < 20)
    return { peak, name: "Golden-hour chaser", line: "You saved your best for the soft light." };
  return { peak, name: "Night owl", line: "The good stories started after dark." };
};

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const shareText = (u: UnwrappedYear): string => {
  const parts = [
    plural(u.totals.moments, "moment"),
    u.totals.photos > 0 ? plural(u.totals.photos, "photo") : undefined,
    plural(u.totals.experiences, "experience"),
    u.totals.places > 0 ? plural(u.totals.places, "place") : undefined,
    u.distanceKm > 0 ? `${u.distanceKm.toLocaleString()} km` : undefined,
  ].filter((p) => p !== undefined);
  return `My ${u.year} on Story-time: ${parts.join(", ")}.`;
};

// The heatmap's columns: weeks starting on Monday, with blanks before 1 January.
export const heatmapCells = (year: number, days: number[]): Array<number | null> => {
  const lead = (dayOfYearDate(year, 0).getUTCDay() + 6) % 7;
  return [...Array.from({ length: lead }, () => null), ...days];
};

export const heatLevel = (n: number, max: number): 0 | 1 | 2 | 3 | 4 => {
  if (n <= 0) return 0;
  if (max <= 1) return 4;
  const r = n / max;
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
};
