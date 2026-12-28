import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const CONTENT_GROUPS = [
  { id: "learning", label: "ЗНАНИЯ", terms: ["science experiment demonstration", "astronomy space documentary", "educational physics experiment", "how things work engineering", "invention technology demonstration", "microscope nature discovery"] },
  { id: "nature", label: "ПРИРОДА", terms: ["wildlife documentary", "ocean life underwater documentary", "forest wildlife nature", "birds of prey in nature", "volcano glacier nature footage", "national park wildlife"] },
  { id: "engineering", label: "ИНЖЕНЕРИЯ", terms: ["robotics engineering demonstration", "industrial machine process", "bridge construction engineering", "precision manufacturing process", "mechanical restoration workshop", "architecture construction time lapse"] },
  { id: "travel", label: "МИР ВОКРУГ", terms: ["world landmarks travel documentary", "mountain landscape aerial", "historic architecture city tour", "underwater diving exploration", "train journey scenic landscape", "cultural travel destination"] },
  { id: "craft", label: "МАСТЕРСТВО", terms: ["woodworking craft process", "blacksmith metalworking process", "pottery making craft", "painting art process", "professional cooking technique", "traditional craftsmanship"] },
  { id: "sport", label: "СПОРТ И НАВЫКИ", terms: ["athlete training technique", "basketball skills training", "football skills training", "martial arts training technique", "gymnastics practice", "climbing technique training"] },
  { id: "automotive", label: "АВТО И ТЕХНИКА", terms: ["classic car restoration process", "automotive engineering workshop", "motorsport racing", "motorcycle engineering maintenance", "rally racing onboard", "electric vehicle technology"] },
  { id: "design", label: "ДИЗАЙН", terms: ["industrial product design process", "interior architecture design", "3d printing design process", "graphic art creative process", "fashion design workshop", "lighting design installation"] }
];
const MIN_VIDEO_DURATION_SECONDS = 30;
const MAX_VIDEOS_PER_GROUP = 24;
const MIN_VIDEO_SHORT_SIDE = 720;
const MAX_VIDEO_LONG_SIDE = 1280;
const CACHE_TTL = 24 * 60 * 60 * 1000;
const QUERY_TIMEOUT = 9000;
const cache = new Map<string, { until: number; videos: any[] }>();
const inFlight = new Map<string, Promise<{ videos: any[]; cached: boolean; stale?: boolean }>>();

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
function selectVideo(hit: any, group: { id: string; label: string }) {
  const variants = Object.values(hit?.videos || {}).filter((v: any) =>
    v && typeof v.url === "string" && v.url.startsWith("https://") &&
    Number(v.width) > 0 && Number(v.height) > 0
  ) as any[];
  if (!variants.length) return null;
  const hdCandidates = variants.filter(v =>
    Math.min(Number(v.width), Number(v.height)) >= MIN_VIDEO_SHORT_SIDE &&
    Math.max(Number(v.width), Number(v.height)) <= MAX_VIDEO_LONG_SIDE
  );
  // If a clip has no 720p rendition, use its best available source instead of
  // dropping it and leaving the feed with no playable videos.
  const cappedCandidates = variants.filter(v =>
    Math.max(Number(v.width), Number(v.height)) <= MAX_VIDEO_LONG_SIDE
  );
  // Prefer 720p-or-better sources capped at 1280px; if none exist, use the
  // best rendition within that mobile cap before falling back to any source.
  const usable = hdCandidates.length ? hdCandidates : (cappedCandidates.length ? cappedCandidates : variants);
  const portrait = usable.filter(v => Number(v.height) > Number(v.width));
  const candidates = (portrait.length ? portrait : usable)
    .sort((a, b) => Number(a.width) * Number(a.height) - Number(b.width) * Number(b.height));
  const selected = candidates[candidates.length - 1];
  return {
    id: String(hit.id), url: selected.url, width: Number(selected.width), height: Number(selected.height),
    thumbnail: String(selected.thumbnail || ""), tags: String(hit.tags || "Pixabay video"),
    duration: Number(hit.duration || 0), author: String(hit.user || "Pixabay creator"),
    source: String(hit.pageURL || "https://pixabay.com/videos/"), portrait: Number(selected.height) > Number(selected.width), category: group.id, categoryLabel: group.label,
  };
}
async function loadQuery(apiKey: string, term: string, order: string, group: { id: string; label: string }, forceFresh = false) {
  // Pixabay exposes at most 500 results per query: with 200 per page, pages 1–3 cover the full accessible range.
  const page = 1 + Math.floor(Math.random() * 3);
  const key = "curated-v11-mobile720-genre3|" + group.id + "|" + term + "|" + page + "|" + order;
  const saved = cache.get(key);
  if (!forceFresh && saved && saved.until > Date.now()) return { videos: saved.videos, cached: true };
  const flightKey = key;
  const pending = inFlight.get(flightKey);
  if (pending) return pending;
  const task = (async () => {
    const url = new URL("https://pixabay.com/api/videos/");
    url.searchParams.set("key", apiKey); url.searchParams.set("q", term);
    url.searchParams.set("lang", "en"); url.searchParams.set("safesearch", "true");
    url.searchParams.set("per_page", "200"); url.searchParams.set("page", String(page));
    url.searchParams.set("order", order);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), QUERY_TIMEOUT);
    try {
      const upstream = await fetch(url, { headers: { "Accept": "application/json" }, signal: controller.signal });
      if (!upstream.ok) {
        const message = await upstream.text();
        console.error("Pixabay API error", upstream.status, message.slice(0, 250));
        throw new Error(upstream.status === 429 ? "Pixabay rate limit reached" : "Pixabay request failed");
      }
      const data = await upstream.json();
      const videos = (Array.isArray(data.hits) ? data.hits : []).map((hit: any) => selectVideo(hit, group)).filter((video: any) => video && video.duration >= MIN_VIDEO_DURATION_SECONDS);
      const vertical = videos.filter((v: any) => v.portrait);
      const result = vertical.length >= 5 ? vertical : videos;
      if (!result.length) return { videos: [], cached: false };
      cache.set(key, { videos: result, until: Date.now() + CACHE_TTL });
      if (cache.size > 120) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      return { videos: result, cached: false };
    } catch (error) {
      if (saved && Array.isArray(saved.videos) && saved.videos.length) {
        console.warn("Pixabay request failed; serving stale bucket", term, String(error));
        return { videos: saved.videos, cached: true, stale: true };
      }
      throw error;
    } finally { clearTimeout(timeout); }
  })();
  inFlight.set(flightKey, task);
  try { return await task; }
  finally { if (inFlight.get(flightKey) === task) inFlight.delete(flightKey); }
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const apiKey = Deno.env.get("PIXABAY_API_KEY");
  if (!apiKey) return json({ error: "PIXABAY_API_KEY is not configured" }, 503);
  try {
    let excludeIds = new Set<string>();
    let refresh = false;
    let requestedCategory = "all";
    if (req.method === "GET") {
      const requestUrl = new URL(req.url);
      excludeIds = new Set((requestUrl.searchParams.get("exclude") || "").split(",").filter(Boolean).slice(0, 100));
      refresh = requestUrl.searchParams.get("refresh") === "1";
      requestedCategory = requestUrl.searchParams.get("category") || "all";
    } else {
      try {
        const body = await req.json();
        if (Array.isArray(body?.excludeIds)) excludeIds = new Set(body.excludeIds.slice(0, 100).map((id: unknown) => String(id)));
        refresh = body?.refresh === true;
        requestedCategory = typeof body?.category === "string" ? body.category : "all";
      } catch (_) {}
    }

    // A balanced fan-out samples five different interests in parallel.
    const chosenGroup = CONTENT_GROUPS.find(group => group.id === requestedCategory);
    if (requestedCategory !== "all" && !chosenGroup) {
      return json({ error: "Неизвестный жанр ленты." }, 400);
    }
    const groups = chosenGroup ? [chosenGroup] : shuffle(CONTENT_GROUPS).slice(0, 5);
    const queryJobs = groups.flatMap(group => {
      // A selected genre fans out across three distinct search intents, but
      // never includes another group. This keeps long scrolling sessions pure.
      const terms = chosenGroup
        ? shuffle(group.terms).slice(0, 3)
        : [group.terms[Math.floor(Math.random() * group.terms.length)]];
      return terms.map((term, index) => ({
        group, term, order: chosenGroup ? (index === 2 ? "popular" : "latest") : (Math.random() < 0.5 ? "latest" : "popular"),
      }));
    });
    const settled = await Promise.allSettled(queryJobs.map(job =>
      loadQuery(apiKey, job.term, job.order, job.group, refresh)
    ));
    const selected: any[] = [];
    let successfulBuckets = 0, cachedBuckets = 0;
    for (const result of settled) {
      if (result.status !== "fulfilled") {
        console.warn("Tik Blood search bucket failed", String(result.reason));
        continue;
      }
      successfulBuckets++;
      if (result.value.cached) cachedBuckets++;
      selected.push(...shuffle(result.value.videos.filter((item: any) => !excludeIds.has(String(item.id)))).slice(0, MAX_VIDEOS_PER_GROUP));
    }
    const unique = Array.from(new Map(selected.map(item => [String(item.id), item])).values());
    if (!unique.length) {
      return json({ error: "Новые ролики пока недоступны. Текущая лента сохранена — повторяю поиск." },
        503, { "Retry-After": "8" });
    }
    return json({
      videos: shuffle(unique).slice(0, 120),
      categories: CONTENT_GROUPS.map(group => ({ id: group.id, label: group.label })),
      activeCategory: chosenGroup?.id || "all",
      cached: successfulBuckets > 0 && cachedBuckets === successfulBuckets,
      count: Math.min(unique.length, 120),
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Feed temporarily unavailable";
    console.error("Tik Blood feed error", message);
    const limited = message.toLowerCase().includes("rate limit");
    return json({ error: limited ? "Pixabay rate limit reached. Try again shortly." : message },
      limited ? 429 : 502, limited ? { "Retry-After": "30" } : {});
  }
});
