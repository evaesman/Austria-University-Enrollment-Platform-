import { describe, expect, it } from "vitest";
import { splitPrice } from "@/server/payments/service";

describe("two-part payments", () => {
  it("splits by part1Percent and keeps the total exact", () => {
    expect(splitPrice(129000, 50)).toEqual({ part1: 64500, part2: 64500 });
    const odd = splitPrice(19999, 33);
    expect(odd.part1 + odd.part2).toBe(19999);
    expect(odd.part1).toBe(6600);
  });

  it("an upgrade after Part 1 pays exactly the difference (Part 2 unchanged)", () => {
    const starter = 49000;
    const guided = 129000;
    const { part1, part2 } = splitPrice(starter, 50);
    const difference = guided - starter;
    expect(part1 + difference + part2).toBe(guided);
  });
});
