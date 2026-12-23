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
const voiceListRequests = new Map<string, number[]>();
type SpeechifyVoice = { id: string; display_name: string; locale?: string; gender?: string; preview_audio?: string; staff_pick_rank?: number; tags?: string[] };
let voiceCatalogCache: { expiresAt: number; voices: SpeechifyVoice[] } | null = null;

async function getRussianFemaleVoices(speechifyKey: string): Promise<SpeechifyVoice[]> {
  if (voiceCatalogCache && voiceCatalogCache.expiresAt > Date.now()) return voiceCatalogCache.voices;
  const voices: SpeechifyVoice[] = [];
  let cursor = "";
  for (let page = 0; page < 8; page++) {
    const params = new URLSearchParams({ type: "shared", locale: "ru", gender: "female", model: "simba-3.5", limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const response = await fetch("https://api.speechify.ai/v1/voices?" + params.toString(), {
      headers: { "Authorization": "Bearer " + speechifyKey },
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      throw new Error("Speechify voice catalog HTTP " + response.status + ": " + detail);
    }
    const payload = await response.json();
    const pageVoices = Array.isArray(payload.voices) ? payload.voices : [];
    for (const voice of pageVoices) {
      const supportsRussian = Array.isArray(voice.models) && voice.models.some((model: any) =>
        model.name === "simba-3.5" && Array.isArray(model.languages) &&
        model.languages.some((language: any) => String(language.locale || "").toLowerCase().startsWith("ru"))
      );
      if (typeof voice.id !== "string" || !voice.id || voice.gender !== "female" || !supportsRussian) continue;
      const preview = typeof voice.preview_audio === "string" && voice.preview_audio.startsWith("https://") ? voice.preview_audio : "";
      voices.push({
        id: voice.id,
        display_name: typeof voice.display_name === "string" ? voice.display_name : voice.id,
        locale: typeof voice.locale === "string" ? voice.locale : "ru",
        gender: "female",
        preview_audio: preview,
        staff_pick_rank: Number.isInteger(voice.staff_pick_rank) ? voice.staff_pick_rank : undefined,
        tags: Array.isArray(voice.tags) ? voice.tags.filter((tag: unknown): tag is string => typeof tag === "string").slice(0, 12) : [],
      });
    }
    if (payload.has_more !== true || typeof payload.next_cursor !== "string" || !payload.next_cursor) break;
    cursor = payload.next_cursor;
  }
  if (!voices.length) throw new Error("Speechify не вернул активные русские женские голоса Simba 3.5.");
  voiceCatalogCache = { expiresAt: Date.now() + 10 * 60 * 1000, voices };
  return voices;
}


Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const suppliedKey = req.headers.get("apikey") || "";
  let expectedKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  try {
    const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    expectedKey = publishable.default || expectedKey;
  } catch { /* legacy anon key fallback */ }
  if (!expectedKey || suppliedKey !== expectedKey) return json({ error: "Unauthorized app request." }, 401);

  const clientIp = req.headers.get("cf-connecting-ip")
    || req.headers.get("x-real-ip")
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown-client";
  let body: { action?: unknown; text?: unknown; mood?: unknown; voiceId?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }

  const now = Date.now();
  const isVoiceListRequest = body.action === "list_voices";
  const requestBucket = isVoiceListRequest ? voiceListRequests : requests;
  const requestLimit = isVoiceListRequest ? 4 : 8;
  const recent = (requestBucket.get(clientIp) || []).filter((time) => now - time < 60_000);
  if (recent.length >= requestLimit) return json({ error: isVoiceListRequest ? "Слишком частый запрос списка голосов. Подожди минуту." : "Лимит озвучивания: подожди минуту." }, 429);
  recent.push(now);
  requestBucket.set(clientIp, recent);
  const speechifyKey = Deno.env.get("SPEECHIFY_API_KEY");
  if (!speechifyKey) return json({ error: "На сервере не настроен SPEECHIFY_API_KEY." }, 503);
  try {
    const configuredVoiceId = Deno.env.get("SPEECHIFY_VOICE_ID") || "";
    if (body.action === "list_voices") {
      const voices = await getRussianFemaleVoices(speechifyKey);
      const defaultVoiceId = configuredVoiceId || voices[0]?.id || "";
      const visibleVoices = voices.map(voice => ({ ...voice }));
      if (defaultVoiceId && !visibleVoices.some(voice => voice.id === defaultVoiceId)) {
        visibleVoices.unshift({ id: defaultVoiceId, display_name: "Текущий голос Хикари", locale: "ru-RU", gender: "female", preview_audio: "" });
      }
      return json({ voices: visibleVoices, defaultVoiceId });
    }
    if (typeof body.text !== "string") return json({ error: "Не передан текст для озвучивания." }, 400);
    const text = body.text.trim();
    if (!text || text.length > 2000) return json({ error: "Текст должен содержать от 1 до 2000 символов за запрос." }, 400);
    const requestedVoiceId = typeof body.voiceId === "string" ? body.voiceId.trim() : "";
    let voiceId = configuredVoiceId;
    if (requestedVoiceId && requestedVoiceId !== configuredVoiceId) {
      const voices = await getRussianFemaleVoices(speechifyKey);
      if (!voices.some(voice => voice.id === requestedVoiceId)) return json({ error: "Выбранный голос Хикари недоступен." }, 400);
      voiceId = requestedVoiceId;
    }
    if (!voiceId) {
      const voices = await getRussianFemaleVoices(speechifyKey);
      voiceId = voices[0]?.id || "";
    }
    if (!voiceId) return json({ error: "В каталоге Speechify не найден доступный русский женский голос." }, 503);
    const mood = typeof body.mood === "string" ? body.mood : "";
    const rate = mood === "sad" ? "slow" : mood === "laughs" ? "fast" : "medium";
    const escapedText = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const response = await fetch("https://api.speechify.ai/v1/audio/speech", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${speechifyKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: `<speak><prosody rate="${rate}">${escapedText}</prosody></speak>`,
        voice_id: voiceId,
        model: "simba-3.5",
        language: "ru-RU",
        audio_format: "mp3",
      }),
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 700);
      const status = response.status === 429 ? 429 : response.status === 402 ? 402 : response.status === 401 ? 503 : 502;
      return json({
        error: response.status === 402
          ? "У Speechify закончился бесплатный баланс или текущий тариф не разрешает озвучивание."
          : response.status === 401
            ? "Speechify отклонил API-ключ. Проверь SPEECHIFY_API_KEY в Supabase Secrets."
            : response.status === 429
              ? "Speechify временно ограничил частоту запросов."
              : "Speechify не смог создать озвучку.",
        provider_status: response.status,
        detail,
      }, status);
    }

    const payload = await response.json();
    if (typeof payload.audio_data !== "string" || !payload.audio_data) {
      return json({ error: "Speechify вернул пустой аудиофайл." }, 502);
    }

    const binary = atob(payload.audio_data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    return new Response(bytes, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "audio/mpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[hikari-tts] Speechify request failed:", error);
    return json({ error: "Не удалось связаться с Speechify. Проверь соединение." }, 502);
  }
});
