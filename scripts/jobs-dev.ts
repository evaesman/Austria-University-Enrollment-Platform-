/**
 * Local cron runner: calls the cron routes of a running app (pnpm dev / pnpm start), like a scheduler would in production.
 * reminders every minute (every 15 minutes in production), rules-review and retention once at start and then daily.
 */
try {
  process.loadEnvFile(".env");
} catch {
  // no .env: use the environment as is
}

const base = process.env.APP_URL || "http://localhost:3000";
const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error("CRON_SECRET is not set (see .env.example)");
  process.exit(1);
}

async function call(job: string) {
  try {
    const res = await fetch(`${base}/api/cron/${job}`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    console.log(new Date().toISOString(), job, res.status, await res.text());
  } catch (e) {
    console.error(new Date().toISOString(), job, "failed:", (e as Error).message);
  }
}

const daily = ["rules-review", "retention"];
await call("reminders");
for (const j of daily) await call(j);
setInterval(() => void call("reminders"), 60_000);
setInterval(() => daily.forEach((j) => void call(j)), 86_400_000);
console.log(`jobs:dev running against ${base} (Ctrl+C to stop)`);
export {};
