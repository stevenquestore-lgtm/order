const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const requests = new Map<string, number[]>();
const VOICE_ID = "cb404f2d35334184839c66cbab7937b2";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // The mobile app uses a public publishable key. This endpoint never accepts
  // or returns the HeyGen secret; it only checks that the caller belongs to
  // this app and keeps a small per-IP abuse limit.
  const suppliedKey = req.headers.get("apikey") || "";
  let expectedKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  try {
    const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    expectedKey = publishable.default || expectedKey;
  } catch { /* use legacy anon key when the new key map is unavailable */ }
  if (!expectedKey || suppliedKey !== expectedKey) return json({ error: "Unauthorized app request." }, 401);

  const clientIp = req.headers.get("cf-connecting-ip")
    || req.headers.get("x-real-ip")
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown-client";
  const now = Date.now();
  const recent = (requests.get(clientIp) || []).filter((time) => now - time < 60_000);
  if (recent.length >= 8) return json({ error: "Лимит озвучивания: подожди минуту." }, 429);
  recent.push(now);
  requests.set(clientIp, recent);

  let body: { text?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  if (typeof body.text !== "string") return json({ error: "Не передан текст для озвучивания." }, 400);
  const text = body.text.trim();
  const mood = typeof body.mood === 'string' && ['laughs', 'whispers', 'sad'].includes(body.mood) ? body.mood : '';
  const speechText = mood ? '[' + mood + '] ' + text : text;
  if (!text || text.length > 3000) return json({ error: "Текст должен содержать от 1 до 3000 символов." }, 400);

  const heygenKey = Deno.env.get("HEYGEN_API_KEY");
  if (!heygenKey) return json({ error: "На сервере не настроен HeyGen API key." }, 503);

  try {
    const response = await fetch("https://api.heygen.com/v3/models/audio/tts", {
      method: "POST",
      headers: {
        "X-Api-Key": heygenKey,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg,audio/*",
      },
      body: JSON.stringify({
        model: "heygen-voice-1-turbo-free",
        voice_id: VOICE_ID,
        text: speechText,
      }),
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      return json({
        error: response.status === 429
          ? "Лимит HeyGen достигнут. Попробуй позже."
          : "HeyGen не смог создать озвучку.",
        provider_status: response.status,
        detail,
      }, response.status === 429 ? 429 : 502);
    }

    const contentType = response.headers.get("content-type") || "audio/mpeg";
    if (!contentType.toLowerCase().startsWith("audio/")) {
      return json({ error: "HeyGen вернул неожиданный формат аудио." }, 502);
    }
    return new Response(await response.arrayBuffer(), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return json({ error: "Не удалось связаться с HeyGen. Проверь соединение." }, 502);
  }
});
