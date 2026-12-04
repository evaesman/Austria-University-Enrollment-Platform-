/**
 * Public base URL for emails, signed links and payment redirects.
 * APP_URL wins; on Vercel it falls back to the project's production domain (or this deployment's URL).
 */
export function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (host) return `https://${host}`;
  return "http://localhost:3000";
}
