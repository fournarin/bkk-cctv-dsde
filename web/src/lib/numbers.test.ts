import { describe, expect, test } from "vitest";
import { busyCount, cameras } from "./day";
import { plain } from "./find";
import { DARK, odds, windows } from "./week";

describe("the numbers on the page", () => {
  test("busy places at the two rush hours", () => {
    expect(busyCount(1060, "work")).toBe(67);
    expect(busyCount(460, "work")).toBe(51);
  });

  test("unusual hours in the week", () => {
    expect(odds).toHaveLength(66);
  });

  test("suggested windows end by dark for every camera", () => {
    expect(cameras).toHaveLength(99);
    for (const kind of ["work", "free"] as const) {
      for (const hours of [1, 2, 3]) {
        cameras.forEach((_, index) => {
          const spans = windows([index], { hours, kind, from: 6, to: DARK });
          for (const span of [...spans.best, ...(spans.least ? [spans.least] : [])]) expect(span.end).toBeLessThanOrEqual(18);
        });
      }
    }
  });

  test("spellings of one road read the same", () => {
    expect(plain("Rama IX Road")).toBe(plain("Rama 9"));
    expect(plain("Sathorn")).toBe(plain("Sathon"));
    expect(plain("Ladprao")).toBe(plain("Lat Phrao"));
  });

  test("cameras that keep their habit", () => {
    expect(cameras.filter((camera) => camera.steady)).toHaveLength(55);
  });
});
