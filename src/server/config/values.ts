import { db } from "@/lib/db";

/** Admin-editable configuration values (section 8.3). Always read from DB, with a code fallback. */
export async function getConfigValue<T = unknown>(key: string, fallback: T): Promise<T> {
  const row = await db.configValue.findUnique({ where: { key } });
  return (row?.value as T) ?? fallback;
}

export async function getConfigNumber(key: string, fallback: number): Promise<number> {
  const v = await getConfigValue<unknown>(key, fallback);
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function getConfigBool(key: string, fallback: boolean): Promise<boolean> {
  const v = await getConfigValue<unknown>(key, fallback);
  return typeof v === "boolean" ? v : v === "true";
}

export async function getConfigMap(keys: string[]) {
  const rows = await db.configValue.findMany({ where: { key: { in: keys } } });
  return Object.fromEntries(rows.map((r) => [r.key, r]));
}

export async function isFeatureEnabled(key: string): Promise<boolean> {
  const f = await db.featureFlag.findUnique({ where: { key } });
  return !!f?.enabled;
}
