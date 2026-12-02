import { chromium } from "@playwright/test";
const b = await chromium.launch();
for (const [w,h,name] of [[375,800,"mobile"],[1280,800,"desktop"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto("http://localhost:3000/ru/sign-in");
  await p.fill("#email","ivan.ru.bachelor@demo.local"); await p.fill("#password","Demo1234!demo");
  await p.click("[data-testid=signin-submit]"); await p.waitForURL(/\/app$/);
  await p.screenshot({ path: `/tmp/claude-0/app-${name}.png` });
  await p.goto("http://localhost:3000/de/sign-in?switch=1"); 
}
await b.close();
