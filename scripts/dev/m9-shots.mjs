import { chromium } from "@playwright/test";
const OUT = "/mnt/project-files/enrollment-platform/m9/";
const B = "http://localhost:3000";
const b = await chromium.launch();
async function ctx(width, email) {
  const c = await b.newContext({ viewport: { width, height: width < 500 ? 812 : 900 }, deviceScaleFactor: 2 });
  await c.addCookies([{ name: "consent", value: "essential", url: B }]);
  const p = await c.newPage();
  if (email) {
    await p.goto(`${B}/en/sign-in`);
    await p.locator("#email").fill(email);
    await p.locator("#password").fill("Demo1234!demo");
    await p.locator('form button[type="submit"]').first().click();
    await p.waitForURL(/\/(app|office)/);
  }
  return p;
}
let p = await ctx(1280, "lena.erasmus@demo.local");
await p.goto(`${B}/en/app`, { waitUntil: "networkidle" });
await p.screenshot({ path: OUT + "1-erasmus-dashboard.png", fullPage: true });
p = await ctx(375, "lena.erasmus@demo.local");
await p.goto(`${B}/de/app`, { waitUntil: "networkidle" });
await p.screenshot({ path: OUT + "2-erasmus-dashboard-mobile-de.png", fullPage: true });
p = await ctx(1280);
await p.goto(`${B}/ru`, { waitUntil: "networkidle" });
await p.screenshot({ path: OUT + "3-header-1280-ru.png", clip: { x: 0, y: 0, width: 1280, height: 70 } });
await b.close();
