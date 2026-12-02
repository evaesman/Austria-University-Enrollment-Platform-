import { chromium } from "@playwright/test";
const out = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, timezoneId: "Europe/Vienna" });
await ctx.addCookies([{ name: "consent", value: "essential", domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const shot = async (name, full = false) => { await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${name}.png`, fullPage: full }); };
await p.goto("http://localhost:3000/en"); await shot("1-home", true);
// Quiz result
await p.goto("http://localhost:3000/en/quiz");
const A = { level: "BACHELOR", language: "ANY", german: "B", budget: "MID", city: "ANY", subjects: ["math", "informatics"], enjoy: "puzzles", strengths: ["logic"], workplace: "computer", career: "tech", project: "app" };
const ids = Object.keys(A);
for (const [i, id] of ids.entries()) {
  for (const o of [].concat(A[id])) await p.locator(`[data-question="${id}"] [data-option="${o}"]`).click();
  await p.getByTestId(i === ids.length - 1 ? "quiz-finish" : "quiz-next").click();
}
await p.waitForURL(/quiz\/result/); await shot("2-quiz-result", true);
await p.goto("http://localhost:3000/en/programs?field=computer_science"); await p.getByTestId("program-open").first().click(); await shot("3-program-drawer");
await p.goto("http://localhost:3000/en/free-checklist"); await p.getByTestId("free-generate").click(); await p.getByTestId("free-result").waitFor(); await shot("4-free-checklist", true);
await p.goto("http://localhost:3000/en/book"); await p.getByTestId("slot-option").first().waitFor(); await shot("5-book", true);
// Student choice with compare
await p.goto("http://localhost:3000/en/sign-in"); await p.fill("#email", "ivan.ru.bachelor@demo.local"); await p.fill("#password", "Demo1234!demo"); await p.click("[data-testid=signin-submit]"); await p.waitForURL((u) => !u.pathname.includes("sign-in"));
await p.goto("http://localhost:3000/en/app/choice"); const ids2 = await p.getByTestId("compare-check").evaluateAll((els) => els.map((e) => e.value));
await p.goto(`http://localhost:3000/en/app/choice?${ids2.slice(0, 3).map((x) => `compare=${x}`).join("&")}`); await shot("6-choice-compare", true);
// Mobile home
const m = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
await m.addCookies([{ name: "consent", value: "essential", domain: "localhost", path: "/" }]);
const mp = await m.newPage(); await mp.goto("http://localhost:3000/ru"); await mp.waitForTimeout(800); await mp.screenshot({ path: `${out}/7-home-mobile-ru.png` });
await b.close();
