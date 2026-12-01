// Dev helper: deep-merge a patch file { en: {...}, ru: {...}, uk: {...}, de: {...} } into messages/*.json
import fs from "node:fs";
const patch = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const merge = (a, b) => {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === "object" && !Array.isArray(v)) a[k] = merge(a[k] ?? {}, v);
    else a[k] = v;
  }
  return a;
};
for (const loc of ["en", "ru", "uk", "de"]) {
  if (!patch[loc]) throw new Error(`patch missing ${loc}`);
  const file = `messages/${loc}.json`;
  const cur = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify(merge(cur, patch[loc]), null, 2) + "\n");
}
console.log("merged", process.argv[2]);
