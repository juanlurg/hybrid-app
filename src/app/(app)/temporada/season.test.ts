import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/domain/calendar";

import { seasonByMonth } from "./season";

describe("seasonByMonth", () => {
  const months = seasonByMonth(
    Array.from({ length: 36 }, (_, i) => ({
      startsOn: addDays("2026-09-28", i * 7),
      marks: [],
    })),
  );

  it("draws each month in whole weeks", () => {
    expect(months.map((m) => [m.key, m.days.length / 7])).toEqual([
      ["2026-09", 1],
      ["2026-10", 5],
      ["2026-11", 6],
      ["2026-12", 5],
      ["2027-01", 5],
      ["2027-02", 4],
      ["2027-03", 5],
      ["2027-04", 5],
      ["2027-05", 6],
      ["2027-06", 1],
    ]);
  });

  it("puts a week between two months in both", () => {
    const january = months.find((m) => m.key === "2027-01")!;
    expect(january.name).toBe("Enero");
    expect(january.days[0].date).toBe("2026-12-28");
    expect(january.days.map((d) => d.date)).toContain("2027-01-01");
  });
});
