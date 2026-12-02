// Signs in as a seeded student and prints a Cookie header for Lighthouse.
import { chromium } from "@playwright/test";
const b = await chromium.launch();
const ctx = await b.newContext();
await ctx.addCookies([{ name: "consent", value: "essential", url: "http://localhost:3000" }]);
const p = await ctx.newPage();
await p.goto("http://localhost:3000/en/sign-in");
await p.locator("#email").fill(process.argv[2] ?? "olga.ru.master@demo.local");
await p.locator("#password").fill("Demo1234!demo");
await p.getByRole("button", { name: /sign in/i }).first().click();
await p.waitForURL(/\/app/);
console.log((await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; "));
await b.close();
