// Runs axe (WCAG 2 A/AA) and a 375px overflow check over the main pages for each role.
import { chromium } from "@playwright/test";
import fs from "node:fs";
const AXE = fs.readFileSync(process.env.AXE_PATH, "utf8");
const BASE = "http://localhost:3000";
const PW = "Demo1234!demo";
const sets = {
  public: { email: null, pages: ["/en", "/ru", "/en/programs", "/en/programs?program=x", "/en/quiz", "/en/free-checklist", "/en/guides", "/en/stories", "/en/book", "/en/pricing", "/en/imprint", "/en/nope", "/en/privacy", "/en/sign-in", "/en/sign-up"] },
  student: { email: "olga.ru.master@demo.local", pages: ["/en/app", "/en/app/checklist", "/en/app/documents", "/en/app/applications", "/en/app/chat", "/en/app/requests", "/en/app/billing", "/en/app/profile", "/en/app/choice", "/uk/app"] },
  erasmus: { email: "lena.erasmus@demo.local", pages: ["/de/app", "/de/app/choice", "/de/app/checklist"] },
  agent: { email: "agent.max@demo.local", pages: ["/en/office", "/en/office/cases", "/en/office/exceptions", "/en/office/calls"] },
  admin: { email: null, pages: [] },
};
const b = await chromium.launch();
const out = [];
for (const [name, s] of Object.entries(sets)) {
  if (!s.pages.length) continue;
  for (const width of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width, height: 800 } });
    await ctx.addCookies([{ name: "consent", value: "essential", url: BASE }]);
    const p = await ctx.newPage();
    if (s.email) {
      await p.goto(`${BASE}/en/sign-in`);
      await p.locator("#email").fill(s.email);
      await p.locator("#password").fill(PW);
      await p.locator('form button[type="submit"]').first().click();
      await p.waitForURL(/\/(app|office)/);
    }
    for (const path of s.pages) {
      await p.goto(BASE + path, { waitUntil: "networkidle" }).catch(() => {});
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) out.push(`${name} ${width} ${path} OVERFLOW ${overflow}px`);
      if (width !== 375) continue;
      await p.addScriptTag({ content: AXE });
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes.slice(0, 3).map((x) => x.target.join(" ") + " :: " + x.failureSummary.split("\n").slice(1, 2).join("")) })));
      for (const v of r) out.push(`${name} ${path} ${v.id} (${v.impact}) x${v.n}\n    ${v.t.join("\n    ")}`);
    }
    await ctx.close();
  }
}
await b.close();
console.log(out.join("\n") || "clean");
