import { describe, it, expect } from "vitest";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uk from "../../messages/uk.json";
import de from "../../messages/de.json";

function keys(o: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("message files", () => {
  const base = keys(en).sort();
  for (const [name, file] of Object.entries({ ru, uk, de })) {
    it(`${name} has exactly the same keys as en`, () => expect(keys(file).sort()).toEqual(base));
  }
});
