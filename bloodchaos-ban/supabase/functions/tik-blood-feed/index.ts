import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const TERMS = ["nature","animals","cars","travel","sports","ocean","city","food","dance","technology","space","funny","music","people","mountains","flowers","architecture","wildlife","motorcycle","extreme sports","night city","street food","adventure","waterfall","snow"];
const CACHE_TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { until: number; videos: any[] }>();

function pick<T>(items: T[]): T { return items[Math.floor(Math.random() * items.length)]; }
function shuffle<T>(items: T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: {
    ...corsHeaders, "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache", ...extraHeaders,
  }});
}
function selectVideo(hit: any) {
  const variants = Object.values(hit?.videos || {}).filter((v: any) =>
    v && typeof v.url === "string" && v.url.startsWith("https://") &&
    Number(v.width) > 0 && Number(v.height) > 0
  ) as any[];
  if (!variants.length) return null;
  const portrait = variants.filter(v => v.height > v.width);
  const candidates = (portrait.length ? portrait : variants)
    .sort((a, b) => Number(b.width) * Number(b.height) - Number(a.width) * Number(a.height));
  const selected = candidates.find(v => Number(v.width) >= 720 && Number(v.width) <= 1080) ||
    candidates.find(v => Number(v.width) <= 1440) || candidates[0];
  return {
    id: String(hit.id), url: selected.url, width: Number(selected.width), height: Number(selected.height),
    thumbnail: String(selected.thumbnail || ""), tags: String(hit.tags || "Pixabay video"),
    duration: Number(hit.duration || 0), author: String(hit.user || "Pixabay creator"),
    source: String(hit.pageURL || "https://pixabay.com/videos/"), portrait: Boolean(portrait.length),
  };
}
async function loadQuery(apiKey: string, term: string, page: number, order: string) {
  const key = term + "|" + page + "|" + order;
  const saved = cache.get(key);
  if (saved && saved.until > Date.now()) return { videos: saved.videos, cached: true };
  const url = new URL("https://pixabay.com/api/videos/");
  url.searchParams.set("key", apiKey); url.searchParams.set("q", term);
  url.searchParams.set("lang", "en"); url.searchParams.set("safesearch", "true");
  url.searchParams.set("per_page", "80"); url.searchParams.set("page", String(page));
  url.searchParams.set("order", order);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const upstream = await fetch(url, { headers: { "Accept": "application/json" }, signal: controller.signal });
    if (!upstream.ok) {
      const message = await upstream.text();
      console.error("Pixabay API error", upstream.status, message.slice(0, 250));
      throw new Error(upstream.status === 429 ? "Pixabay rate limit reached" : "Pixabay request failed");
    }
    const data = await upstream.json();
    const videos = (Array.isArray(data.hits) ? data.hits : []).map(selectVideo).filter(Boolean);
    const vertical = videos.filter((v: any) => v.portrait);
    const result = vertical.length >= 5 ? vertical : videos;
    if (!result.length) return { videos: [], cached: false };
    cache.set(key, { videos: result, until: Date.now() + CACHE_TTL });
    if (cache.size > 120) { const oldest = cache.keys().next().value; if (oldest) cache.delete(oldest); }
    return { videos: result, cached: false };
  } catch (error) {
    // Keep the last successful bucket available during temporary Pixabay outages/rate limits.
    if (saved && Array.isArray(saved.videos) && saved.videos.length) {
      console.warn("Pixabay request failed; serving stale bucket", term, String(error));
      return { videos: saved.videos, cached: true, stale: true };
    }
    throw error;
  } finally { clearTimeout(timeout); }
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const apiKey = Deno.env.get("PIXABAY_API_KEY");
  if (!apiKey) return json({ error: "PIXABAY_API_KEY is not configured" }, 503);
  try {
    let excludeIds = new Set<string>();
    try {
      const body = await req.json();
      if (Array.isArray(body?.excludeIds)) excludeIds = new Set(body.excludeIds.slice(0, 100).map((id: unknown) => String(id)));
    } catch (_) {}
    let selected: any[] = [];
    let wasCached = true;
    const tried = new Set<string>();
    for (let attempt = 0; attempt < 5; attempt++) {
      let term = pick(TERMS), page = 1 + Math.floor(Math.random() * 10);
      let order = Math.random() > 0.5 ? "popular" : "latest";
      let key = term + "|" + page + "|" + order;
      while (tried.has(key)) {
        term = pick(TERMS); page = 1 + Math.floor(Math.random() * 10);
        order = Math.random() > 0.5 ? "popular" : "latest"; key = term + "|" + page + "|" + order;
      }
      tried.add(key);
      let result: { videos: any[]; cached: boolean; stale?: boolean };
      try {
        result = await loadQuery(apiKey, term, page, order);
      } catch (error) {
        // A single failing Pixabay search must not discard clips gathered by earlier buckets.
        console.warn("Tik Blood search bucket failed", term, page, String(error));
        continue;
      }
      wasCached = wasCached && result.cached;
      selected.push(...result.videos.filter((item: any) => !excludeIds.has(String(item.id))));
      if (selected.length >= 24) break;
    }
    const unique = Array.from(new Map(selected.map(item => [String(item.id), item])).values());
    if (!unique.length) return json({ error: "No new videos found. Refresh the feed again." }, 404);
    return json({ videos: shuffle(unique).slice(0, 80), cached: wasCached, count: Math.min(unique.length, 80), generatedAt: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Feed temporarily unavailable";
    console.error("Tik Blood feed error", message);
    const limited = message.toLowerCase().includes("rate limit");
    return json({ error: limited ? "Pixabay rate limit reached. Try again shortly." : message }, limited ? 429 : 502, limited ? { "Retry-After": "30" } : {});
  }
});
