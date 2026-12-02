import { chromium } from "@playwright/test";
const b = await chromium.launch();
for (const w of [1280, 1024]) for (const l of ["en", "ru", "uk", "de"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 200 } });
  await ctx.addCookies([{ name: "consent", value: "essential", url: "http://localhost:3000" }]);
  const p = await ctx.newPage();
  await p.goto(`http://localhost:3000/${l}`);
  const h = await p.locator("header").first().boundingBox();
  console.log(w, l, "header height", h.height);
  await p.screenshot({ path: `/tmp/claude-0/hdr-${w}-${l}.png`, clip: { x: 0, y: 0, width: w, height: 70 } });
  await ctx.close();
}
await b.close();
