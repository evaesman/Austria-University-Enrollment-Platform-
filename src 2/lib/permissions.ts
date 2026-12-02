import type { Role } from "@prisma/client";

/**
 * Role-based access control. Used by middleware (area access) and by every server
 * action / route handler (resource access). Never rely on the UI alone.
 */

export type Actor = { id: string; role: Role };

export type Action =
  // student-owned resources
  | "profile:read"
  | "profile:update"
  | "case:read"
  | "case:update" // checklist status, notes, stage control (staff)
  | "case:assign"
  | "case:exception"
  | "case:handlerMode"
  | "case:referral"
  | "checklist:studentComplete"
  | "document:upload"
  | "document:read"
  | "document:review"
  | "form:edit"
  | "form:review"
  | "chat:read"
  | "chat:send"
  | "chat:internalNote"
  | "request:create"
  | "request:read"
  | "request:answer"
  | "refund:approve"
  | "payment:pay"
  | "payment:read"
  // staff areas
  | "office:access"
  | "cases:all"
  | "exceptions:read"
  | "rules:read"
  | "rules:write"
  | "rules:publish"
  | "analytics:read"
  | "admin:access";

/** Minimal shape of a case-scoped resource used for ownership checks. */
export type Resource = {
  studentId?: string | null;
  assignedAgentId?: string | null;
  /** For a RequestTicket of type REFUND, etc. */
  kind?: string;
};

const STAFF: Role[] = ["AGENT", "SENIOR_AGENT", "RULES_OWNER", "ADMIN"];
const CASE_HANDLERS: Role[] = ["AGENT", "SENIOR_AGENT", "ADMIN"];

export function isStaff(role: Role) {
  return STAFF.includes(role);
}

/** Actions a student may take on resources they own. */
const STUDENT_OWN: Action[] = [
  "profile:read",
  "profile:update",
  "case:read",
  "checklist:studentComplete",
  "document:upload",
  "document:read",
  "form:edit",
  "chat:read",
  "chat:send",
  "request:create",
  "request:read",
  "payment:pay",
  "payment:read",
];

/** Actions an agent may take on cases assigned to them. */
const AGENT_ASSIGNED: Action[] = [
  "profile:read",
  "case:read",
  "case:update",
  "case:exception",
  "case:referral",
  "document:read",
  "document:upload",
  "document:review",
  "form:review",
  "chat:read",
  "chat:send",
  "chat:internalNote",
  "request:read",
  "request:answer",
  "payment:read",
];

/** Area-level actions per role (no resource needed). */
const ROLE_AREAS: Record<Role, Action[]> = {
  STUDENT: [],
  AGENT: ["office:access"],
  SENIOR_AGENT: ["office:access", "cases:all", "exceptions:read", "case:assign", "case:handlerMode", "refund:approve"],
  RULES_OWNER: ["office:access", "rules:read", "rules:write", "rules:publish"],
  ADMIN: [
    "office:access",
    "cases:all",
    "exceptions:read",
    "case:assign",
    "case:handlerMode",
    "refund:approve",
    "rules:read",
    "rules:write",
    "rules:publish",
    "analytics:read",
    "admin:access",
  ],
};

export function can(user: Actor | null | undefined, action: Action, resource?: Resource): boolean {
  if (!user) return false;
  const { role } = user;

  if (ROLE_AREAS[role].includes(action) && !resource) return true;

  // Agents can read the rules (to cite them) but not edit.
  if (action === "rules:read" && isStaff(role)) return true;

  if (!resource) return false;

  if (role === "STUDENT") {
    return resource.studentId === user.id && STUDENT_OWN.includes(action);
  }

  if (role === "ADMIN" || role === "SENIOR_AGENT") {
    // Everything an agent can do, on all cases, plus area actions.
    if (AGENT_ASSIGNED.includes(action)) return true;
    if (ROLE_AREAS[role].includes(action)) return true;
    return false;
  }

  if (role === "AGENT") {
    if (resource.kind === "REFUND" && action === "request:answer") return false; // refunds go to seniors
    return resource.assignedAgentId === user.id && AGENT_ASSIGNED.includes(action);
  }

  // RULES_OWNER has no case access.
  return false;
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "Forbidden") {
    super(message);
  }
}

export function assertCan(user: Actor | null | undefined, action: Action, resource?: Resource): asserts user is Actor {
  if (!can(user, action, resource)) throw new ForbiddenError(`Not allowed: ${action}`);
}

/** Which top-level areas a role may enter (used by middleware). */
export function homeFor(role: Role): string {
  switch (role) {
    case "STUDENT":
      return "/app";
    case "RULES_OWNER":
      return "/office/rules";
    case "ADMIN":
      return "/office/cases";
    default:
      return "/office/cases";
  }
}

/** Office sub-sections and who may open them. */
export const OFFICE_SECTIONS: { prefix: string; roles: Role[] }[] = [
  { prefix: "/office/rules", roles: ["RULES_OWNER", "ADMIN"] },
  { prefix: "/office/analytics", roles: ["ADMIN"] },
  { prefix: "/office/admin", roles: ["ADMIN"] },
  { prefix: "/office/exceptions", roles: ["SENIOR_AGENT", "ADMIN"] },
  { prefix: "/office/cases", roles: CASE_HANDLERS },
  { prefix: "/office/chat", roles: CASE_HANDLERS },
  { prefix: "/office/calls", roles: CASE_HANDLERS },
  { prefix: "/office", roles: STAFF },
];

export function canEnterPath(role: Role, pathWithoutLocale: string): boolean {
  if (pathWithoutLocale === "/app" || pathWithoutLocale.startsWith("/app/")) return role === "STUDENT";
  if (pathWithoutLocale === "/office" || pathWithoutLocale.startsWith("/office/")) {
    const section = OFFICE_SECTIONS.find(
      (s) => pathWithoutLocale === s.prefix || pathWithoutLocale.startsWith(s.prefix + "/"),
    );
    return section ? section.roles.includes(role) : false;
  }
  return true;
}
