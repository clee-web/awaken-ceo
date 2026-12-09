export function buildUtmUrl(base: string, utm: Record<string, string>): string {
  const clean = Object.fromEntries(Object.entries(utm).filter(([, v]) => v && v.trim() !== ""));
  if (Object.keys(clean).length === 0) return base;
  const url = new URL(base);
  for (const [k, v] of Object.entries(clean)) url.searchParams.set(k, v);
  return url.toString();
}
