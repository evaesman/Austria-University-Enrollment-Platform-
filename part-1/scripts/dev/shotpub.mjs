import { chromium } from "@playwright/test";
const [url, out, w = "1280", full = "0"] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(w), height: 900 } });
await p.goto(url); await p.waitForLoadState("load"); await p.waitForTimeout(1200);
await p.screenshot({ path: out, fullPage: full === "1" });
await b.close();
