export function getSite(): string {
  // If a Vercel URL is provided, use it.
  if (import.meta.env.VERCEL_URL) {
    return `https://${import.meta.env.VERCEL_URL}`;
  }

  // If one is provided in the environment, use it.
  if (import.meta.env.SITE) return import.meta.env.SITE;

  return "https://nuro.dev";
}
