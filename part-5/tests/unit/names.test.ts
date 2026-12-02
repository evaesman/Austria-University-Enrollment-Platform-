import { describe, expect, it } from "vitest";
import { compareNames, toLatin } from "@/server/documents/names";
import { maskIdNumbers } from "@/providers/ai/mask";

describe("compareNames", () => {
  it("same name in a different order", () => {
    expect(compareNames("IVANOVA-PETROVA OLGA", "Olga Ivanova-Petrova")).toBe("SAME");
  });
  it("Cyrillic vs Latin is the same", () => {
    expect(toLatin("Шевченко Оксана")).toBe("SHEVCHENKO OKSANA");
    expect(compareNames("Шевченко Оксана", "SHEVCHENKO OKSANA")).toBe("SAME");
  });
  it("ignores a patronymic present on one document only", () => {
    expect(compareNames("IVANOV IVAN SERGEEVICH", "IVANOV IVAN")).toBe("SAME");
  });
  it("transliteration variants are VARIANT, not a mismatch", () => {
    expect(compareNames("SMIRNOVA YULIYA", "SMIRNOVA IULIIA")).toBe("VARIANT");
    expect(compareNames("KHARCHENKO OLEKSII", "HARCHENKO OLEKSIY")).toBe("VARIANT");
  });
  it("a missing second surname is a real mismatch", () => {
    expect(compareNames("IVANOVA-PETROVA OLGA", "IVANOVA OLGA")).toBe("DIFFERENT");
    expect(compareNames("SHEVCHENKO OKSANA", "SHEVCHENKO-BONDAR OKSANA")).toBe("DIFFERENT");
  });
  it("a different surname is a mismatch", () => {
    expect(compareNames("PETROV IVAN", "SIDOROV IVAN")).toBe("DIFFERENT");
  });
});

describe("maskIdNumbers", () => {
  it("masks passport-like numbers and keeps dates", () => {
    expect(maskIdNumbers("Passport 75 1234567 issued 2020-01-02")).toBe("Passport [MASKED] issued 2020-01-02");
    expect(maskIdNumbers("UA FA123456")).toBe("UA [MASKED]");
    expect(maskIdNumbers("serija 45 06 123456")).toBe("serija [MASKED]");
    expect(maskIdNumbers("Olga diploma.pdf")).toBe("Olga diploma.pdf");
  });
});
