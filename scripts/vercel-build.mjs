// Build command for Vercel (see vercel.json). Runs on every deploy:
//  1. generate the Prisma client,
//  2. apply pending migrations (over the direct, unpooled connection when there is one),
//  3. fill the database with demo data, only when DEMO_SEED=1 and the database has no users yet,
//  4. build Next.js.
// Without a database yet (first deploy before Neon is connected) steps 2 and 3 are skipped with a warning.
import { execSync } from "node:child_process";

const bin = new URL("../node_modules/.bin", import.meta.url).pathname;
const run = (cmd, env = {}) =>
  execSync(cmd, { stdio: "inherit", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ...env } });

run("prisma generate");

const directUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!directUrl) {
  console.warn("\n⚠  No DATABASE_URL: skipping migrations and demo data. Connect a database and redeploy.\n");
} else {
  run("prisma migrate deploy", { DATABASE_URL: directUrl });
  if (process.env.DEMO_SEED === "1") {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({ datasourceUrl: directUrl });
    const users = await db.user.count();
    await db.$disconnect();
    if (users === 0) {
      console.log("Empty database: loading demo data…");
      run("tsx prisma/seed/seed.ts", { DATABASE_URL: directUrl, ALLOW_PROD_SEED: "1" });
    } else {
      console.log(`Database already has ${users} users: demo data left as is.`);
    }
  }
}

run("next build");
