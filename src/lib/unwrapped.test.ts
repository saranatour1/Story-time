import { describe, expect, test } from "vite-plus/test";
import {
  distanceLine,
  heatLevel,
  heatmapCells,
  inSeason,
  peakIndex,
  persona,
  seasonYear,
} from "./unwrapped";

describe("unwrapped helpers", () => {
  test("January still unwraps last year; December this one", () => {
    expect(seasonYear(new Date(2027, 0, 20))).toBe(2026);
    expect(seasonYear(new Date(2026, 11, 4))).toBe(2026);
    expect(seasonYear(new Date(2026, 5, 4))).toBe(2026);
    expect(inSeason(new Date(2026, 11, 1))).toBe(true);
    expect(inSeason(new Date(2027, 0, 31))).toBe(true);
    expect(inSeason(new Date(2027, 1, 1))).toBe(false);
  });

  test("distance compares to something you can picture", () => {
    expect(distanceLine(1)).toBe("That's 3 laps of a running track.");
    expect(distanceLine(100)).toBe("That's 2 marathons, back to back.");
    expect(distanceLine(4_008)).toBe("That's 10% of the way around the Earth.");
    expect(distanceLine(80_150)).toBe("That's 2.0 times around the Earth.");
    expect(distanceLine(400_000)).toBe("That's 1.0 times the way to the Moon.");
  });

  test("persona follows the busiest three hours", () => {
    const hours = Array.from({ length: 24 }, () => 0);
    hours[17] = 3;
    hours[18] = 4;
    hours[19] = 2;
    expect(persona(hours)).toMatchObject({ name: "Golden-hour chaser", peak: 18 });
    const late = Array.from({ length: 24 }, () => 0);
    late[23] = 2;
    late[0] = 3;
    late[1] = 1;
    expect(persona(late)).toMatchObject({ name: "Night owl", peak: 0 });
  });

  test("the heatmap starts its first week on Monday", () => {
    // 1 January 2026 is a Thursday: three blanks first.
    expect(heatmapCells(2026, [5, 0]).slice(0, 5)).toEqual([null, null, null, 5, 0]);
    expect(heatLevel(0, 9)).toBe(0);
    expect(heatLevel(9, 9)).toBe(4);
    expect(heatLevel(1, 9)).toBe(1);
    expect(heatLevel(1, 1)).toBe(4);
    expect(peakIndex([1, 4, 4, 2])).toBe(1);
  });
});
