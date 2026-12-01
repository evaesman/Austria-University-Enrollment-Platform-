import { execSync } from "node:child_process";

/** Fresh seed before every e2e run, so tests don't depend on each other's leftovers. */
export default function globalSetup() {
  if (process.env.E2E_SKIP_SEED === "1") return;
  execSync("pnpm db:seed", { stdio: "inherit" });
}
