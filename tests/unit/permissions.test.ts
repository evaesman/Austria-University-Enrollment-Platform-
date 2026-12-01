import { describe, it, expect } from "vitest";
import { can, canEnterPath, homeFor } from "@/lib/permissions";

const student = { id: "s1", role: "STUDENT" as const };
const other = { id: "s2", role: "STUDENT" as const };
const agent = { id: "a1", role: "AGENT" as const };
const agent2 = { id: "a2", role: "AGENT" as const };
const senior = { id: "sa", role: "SENIOR_AGENT" as const };
const rules = { id: "r", role: "RULES_OWNER" as const };
const admin = { id: "ad", role: "ADMIN" as const };
const caseRes = { studentId: "s1", assignedAgentId: "a1" };

describe("can()", () => {
  it("denies anonymous users", () => expect(can(null, "case:read", caseRes)).toBe(false));
  it("student reads own case", () => expect(can(student, "case:read", caseRes)).toBe(true));
  it("student cannot read another student's case", () => expect(can(other, "case:read", caseRes)).toBe(false));
  it("student cannot review documents", () => expect(can(student, "document:review", caseRes)).toBe(false));
  it("student cannot write internal notes", () => expect(can(student, "chat:internalNote", caseRes)).toBe(false));
  it("assigned agent reviews documents", () => expect(can(agent, "document:review", caseRes)).toBe(true));
  it("unassigned agent cannot see the case", () => expect(can(agent2, "case:read", caseRes)).toBe(false));
  it("agent cannot change handler mode", () => expect(can(agent, "case:handlerMode", caseRes)).toBe(false));
  it("agent cannot answer refund requests", () => expect(can(agent, "request:answer", { ...caseRes, kind: "REFUND" })).toBe(false));
  it("senior answers refund requests", () => expect(can(senior, "request:answer", { ...caseRes, kind: "REFUND" })).toBe(true));
  it("senior sees all cases", () => expect(can(senior, "case:read", { studentId: "x", assignedAgentId: "zz" })).toBe(true));
  it("senior changes handler mode", () => expect(can(senior, "case:handlerMode", caseRes)).toBe(true));
  it("senior cannot edit rules", () => expect(can(senior, "rules:write")).toBe(false));
  it("agents can read rules", () => expect(can(agent, "rules:read")).toBe(true));
  it("rules owner edits and publishes rules", () => {
    expect(can(rules, "rules:write")).toBe(true);
    expect(can(rules, "rules:publish")).toBe(true);
  });
  it("rules owner has no case access", () => expect(can(rules, "case:read", caseRes)).toBe(false));
  it("admin can do everything", () => {
    for (const a of ["admin:access", "analytics:read", "rules:publish", "case:assign"] as const) expect(can(admin, a)).toBe(true);
    expect(can(admin, "document:review", caseRes)).toBe(true);
  });
  it("only admin sees analytics", () => {
    expect(can(senior, "analytics:read")).toBe(false);
    expect(can(admin, "analytics:read")).toBe(true);
  });
});

describe("area access", () => {
  it("students only in /app", () => {
    expect(canEnterPath("STUDENT", "/app/chat")).toBe(true);
    expect(canEnterPath("STUDENT", "/office/cases")).toBe(false);
  });
  it("staff never in /app", () => expect(canEnterPath("ADMIN", "/app")).toBe(false));
  it("rules owner only in rules", () => {
    expect(canEnterPath("RULES_OWNER", "/office/rules/abc")).toBe(true);
    expect(canEnterPath("RULES_OWNER", "/office/cases")).toBe(false);
  });
  it("agents not in exceptions/admin", () => {
    expect(canEnterPath("AGENT", "/office/exceptions")).toBe(false);
    expect(canEnterPath("AGENT", "/office/admin")).toBe(false);
  });
  it("public pages open to all", () => expect(canEnterPath("STUDENT", "/pricing")).toBe(true));
  it("home per role", () => {
    expect(homeFor("STUDENT")).toBe("/app");
    expect(homeFor("RULES_OWNER")).toBe("/office/rules");
  });
});
