import { describe, expect, it } from "vitest";
import { detectSensitiveTopic, extractAmounts, extractDates, postCheck, referralsFor, resolveMode } from "@/server/chat/guardrails";
import { detectIntent, mockChatReply } from "@/providers/ai/mock-chat";
import type { ChatContextData } from "@/providers/ai/types";

describe("resolveMode", () => {
  it("uses the case mode when the global flag is off", () => {
    expect(resolveMode("HUMAN", false)).toBe("HUMAN");
    expect(resolveMode("AI_ASSISTED", false)).toBe("AI_ASSISTED");
    expect(resolveMode("AI_AUTONOMOUS", false)).toBe("AI_AUTONOMOUS");
  });
  it("forces autonomous when the flag is on", () => {
    expect(resolveMode("HUMAN", true)).toBe("AI_AUTONOMOUS");
    expect(resolveMode("AI_ASSISTED", true)).toBe("AI_AUTONOMOUS");
  });
});

describe("detectSensitiveTopic", () => {
  it.each([
    ["My permit was refused, can I appeal?", "refusalAppeal"],
    ["Мне отказали в ВНЖ, можно обжаловать?", "refusalAppeal"],
    ["Мені відмовили, чи можна оскаржити?", "refusalAppeal"],
    ["Mein Antrag wurde abgelehnt. Kann ich Einspruch erheben?", "refusalAppeal"],
    ["Do I need to mention my criminal record?", "criminalRecord"],
    ["У меня есть судимость", "criminalRecord"],
    ["Will sanctions affect my bank account?", "sanctions"],
    ["How do I open a bank account in Vienna?", "banking"],
    ["Can I apply for asylum instead?", "legalStatus"],
  ])("%s → %s", (text, topic) => {
    expect(detectSensitiveTopic(text)).toBe(topic);
  });
  it.each(["What's my next step?", "When is my deadline?", "Какой следующий шаг?", "Wann ist meine Frist?"])("%s is not sensitive", (text) => {
    expect(detectSensitiveTopic(text)).toBeNull();
  });
  it("refers refusals to ÖH, OeAD and the immigration authority", () => {
    expect(referralsFor("refusalAppeal")).toEqual(["OEH", "OEAD", "IMMIGRATION_AUTHORITY"]);
  });
});

describe("post-check", () => {
  it("extracts dates in several formats", () => {
    expect(extractDates("by 15.03.2027 or 2027-03-15, 1 April 2027, 5. März 2027, 7 марта 2027")).toEqual(
      expect.arrayContaining(["2027-03-15", "2027-04-01", "2027-03-05", "2027-03-07"]),
    );
  });
  it("extracts amounts", () => {
    expect(extractAmounts("Fee €726.72, also 1.234,56 EUR and 20 €")).toEqual(expect.arrayContaining([726.72, 1234.56, 20]));
  });
  it("passes a reply that only uses facts from the context", () => {
    const ctx = JSON.stringify({ deadlines: [{ dueAt: "2027-01-15" }], fee: 726.72 });
    expect(postCheck("Your deadline is **15.01.2027** and the fee is €726.72.", ctx)).toEqual({ ok: true });
  });
  it("blocks a reply with an invented date or amount", () => {
    const ctx = JSON.stringify({ deadlines: [{ dueAt: "2027-01-15" }] });
    const r = postCheck("Submit by 20.02.2027 and pay 150 EUR.", ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.unknownDates).toEqual(["2027-02-20"]);
      expect(r.unknownAmounts).toEqual([150]);
    }
  });
});

describe("mock chat replies", () => {
  const ctx: ChatContextData = {
    locale: "en",
    student: { firstName: "Ivan", citizenship: "RU", protectionStatus: null, educationLevel: "SCHOOL_11Y" },
    case: { track: "A", stage: "DOCUMENTS", target: null, semester: "2027S", packageTier: "GUIDED", agentName: "Anna" },
    checklist: [
      { sourceId: "item:1", title: "Passport", status: "DONE", category: "DOCUMENT", dueAt: null },
      { sourceId: "item:2", title: "School certificate with apostille", status: "TODO", category: "DOCUMENT", dueAt: "2027-01-15" },
    ],
    deadlines: [{ sourceId: "deadline:1", title: "Application", dueAt: "2099-01-15" }],
    documents: [],
    rules: [],
    guides: [],
    sources: [],
  };
  it("detects intents in four languages", () => {
    expect(detectIntent("What's my next step?")).toBe("nextStep");
    expect(detectIntent("Какой мой следующий шаг?")).toBe("nextStep");
    expect(detectIntent("Який мій наступний крок?")).toBe("nextStep");
    expect(detectIntent("Was ist mein nächster Schritt?")).toBe("nextStep");
    expect(detectIntent("When is my deadline?")).toBe("deadline");
    expect(detectIntent("Hello")).toBeNull();
  });
  it("answers the next step with the first open item, and the reply passes the post-check", () => {
    const r = mockChatReply({ locale: "en", question: "What's my next step?", history: [], context: ctx });
    expect(r.needsHuman).toBe(false);
    expect(r.reply).toContain("School certificate with apostille");
    expect(r.usedSources).toEqual(["item:2"]);
    expect(postCheck(r.reply, JSON.stringify(ctx)).ok).toBe(true);
  });
  it("hands anything else to a person", () => {
    expect(mockChatReply({ locale: "en", question: "Can you recommend a dorm?", history: [], context: ctx }).needsHuman).toBe(true);
  });
});

import { isWithinWorkingHours, zonedTimeToday, DEFAULT_HOURS } from "@/lib/working-hours";

describe("working hours", () => {
  it("knows Vienna office hours", () => {
    // Tue 2026-12-01 10:00 Vienna = 09:00 UTC
    expect(isWithinWorkingHours(DEFAULT_HOURS, new Date("2026-12-01T09:00:00Z"))).toBe(true);
    // Tue 18:30 Vienna
    expect(isWithinWorkingHours(DEFAULT_HOURS, new Date("2026-12-01T17:30:00Z"))).toBe(false);
    // Sat 2026-12-05 12:00 Vienna
    expect(isWithinWorkingHours(DEFAULT_HOURS, new Date("2026-12-05T11:00:00Z"))).toBe(false);
  });
  it("converts a Vienna time to UTC (winter and summer)", () => {
    expect(zonedTimeToday("09:00", "Europe/Vienna", new Date("2026-12-01T12:00:00Z")).toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(zonedTimeToday("09:00", "Europe/Vienna", new Date("2027-07-01T12:00:00Z")).toISOString()).toBe("2027-07-01T07:00:00.000Z");
  });
});
