import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, If-Range, Origin, Accept",
  "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range, Content-Type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }
  const source = new URL(req.url).searchParams.get("src");
  if (!source) return new Response("Missing video source", { status: 400, headers: corsHeaders });
  let upstreamUrl: URL;
  try { upstreamUrl = new URL(source); }
  catch (_) { return new Response("Invalid video source", { status: 400, headers: corsHeaders }); }
  if (upstreamUrl.protocol !== "https:" || upstreamUrl.hostname !== "cdn.pixabay.com" ||
      !upstreamUrl.pathname.startsWith("/video/")) {
    return new Response("Video source is not allowed", { status: 403, headers: corsHeaders });
  }
  const headers = new Headers({ "Accept": "video/mp4,video/*;q=0.9,*/*;q=0.5" });
  const range = req.headers.get("range");
  const ifRange = req.headers.get("if-range");
  if (range) headers.set("Range", range);
  if (ifRange) headers.set("If-Range", ifRange);
  try {
    const upstream = await fetch(upstreamUrl, { method: req.method, headers, redirect: "follow", signal: req.signal });
    const finalUrl = upstream.url ? new URL(upstream.url) : upstreamUrl;
    if (finalUrl.protocol !== "https:" || finalUrl.hostname !== "cdn.pixabay.com") {
      await upstream.body?.cancel();
      return new Response("Video redirect rejected", { status: 502, headers: corsHeaders });
    }
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return new Response("Upstream video unavailable", {
        status: upstream.status === 404 ? 404 : 502,
        headers: { ...corsHeaders, "Cache-Control": "no-store" },
      });
    }
    const responseHeaders = new Headers(corsHeaders);
    for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("Accept-Ranges", "bytes");
    responseHeaders.set("Cache-Control", "public, max-age=1800, s-maxage=1800");
    responseHeaders.set("Content-Disposition", "inline");
    return new Response(req.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    if (req.signal.aborted) return new Response(null, { status: 499, headers: corsHeaders });
    console.error("Tik Blood video proxy failed", String(error));
    return new Response("Video stream temporarily unavailable", {
      status: 502, headers: { ...corsHeaders, "Cache-Control": "no-store" },
    });
  }
});
